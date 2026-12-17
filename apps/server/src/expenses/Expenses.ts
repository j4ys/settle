import {
  type Category,
  CategoryPick,
  Expense,
  ExpenseChanged,
  ExpenseId,
  type ExpenseInput,
  ExpenseNotFound,
  type ExpensePlace,
  IdTaken,
  MemberLeft,
  NotAParticipant,
  NotExpenseCreator,
  NotFriends,
  splitExpense,
  UserId,
} from "@settle/domain"
import { Array as Arr, Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { Friends } from "../friends/Friends.ts"
import { Groups } from "../groups/Groups.ts"
import { expenseJson, visibleTo } from "./expenseJson.ts"

/** Plenty to learn from, and still a small answer. */
const MAX_PICKS = 500

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends
  const groups = yield* Groups

  const expenseById = SqlSchema.findAll({
    Request: Schema.toType(Schema.Struct({ me: UserId, id: ExpenseId })),
    Result: Schema.Struct({ expense: Expense }),
    execute: ({ me, id }) => sql`
      SELECT ${expenseJson(sql)} AS expense
      FROM expenses
      WHERE id = ${id} AND deleted_at IS NULL
        AND ${visibleTo(sql, me)}`,
  })

  const get = Effect.fn("Expenses.get")(function* (me: UserId, id: ExpenseId) {
    const [row] = yield* Effect.orDie(expenseById({ me, id }))
    if (row === undefined) return yield* new ExpenseNotFound()
    return row.expense
  })

  /** Checks that everyone named belongs to the expense, and works out the shares. */
  const sharesFor = Effect.fnUntraced(function* (
    id: ExpenseId,
    people: ReadonlyArray<UserId>,
    input: ExpenseInput,
  ) {
    const shares = yield* Effect.fromResult(splitExpense({ id, ...input }))
    for (const userId of [input.paidBy, ...shares.map((share) => share.userId)]) {
      if (!people.includes(userId)) return yield* new NotAParticipant({ userId })
    }
    return Arr.map(shares, (share) => ({ expenseId: id, ...share }))
  })

  /** Locks the place and returns who an expense there can involve. */
  const lockPlace = Effect.fnUntraced(function* (me: UserId, place: ExpensePlace) {
    if (place.type === "group") {
      yield* groups.lock(place.groupId)
      yield* groups.requireMember(me, place.groupId)
      return yield* groups.memberIds(place.groupId)
    }
    yield* friends.lockPair(me, place.friendId)
    if (!(yield* friends.areFriends(me, place.friendId))) return yield* new NotFriends()
    return [me, place.friendId]
  })

  const create = Effect.fn("Expenses.create")(function* (
    me: UserId,
    expense: {
      readonly id: ExpenseId
      readonly place: ExpensePlace
      readonly input: ExpenseInput
    },
  ) {
    const { id, place, input } = expense
    const columns =
      place.type === "group"
        ? { groupId: place.groupId, userA: null, userB: null }
        : {
            groupId: null,
            userA: [me, place.friendId].sort()[0],
            userB: [me, place.friendId].sort()[1],
          }

    return yield* Effect.gen(function* () {
      const people = yield* lockPlace(me, place)

      // A retry of something we already saved. Nothing about it needs checking again.
      const [saved] = yield* sql`
        SELECT 1 FROM expenses
        WHERE id = ${id} AND created_by = ${me} AND deleted_at IS NULL
          AND group_id IS NOT DISTINCT FROM ${columns.groupId}
          AND user_a IS NOT DISTINCT FROM ${columns.userA}
          AND user_b IS NOT DISTINCT FROM ${columns.userB}`
      if (saved !== undefined) return yield* Effect.orDie(get(me, id))

      const shares = yield* sharesFor(id, people, input)
      const inserted = yield* sql`
        INSERT INTO expenses ${sql.insert({
          id,
          ...columns,
          description: input.description,
          amount: input.amount,
          currency: input.currency,
          paidBy: input.paidBy,
          spentOn: input.spentOn,
          category: input.category,
          categoryPicked: input.categoryPicked,
          splitMethod: input.split.method,
          createdBy: me,
        })}
        ON CONFLICT (id) DO NOTHING
        RETURNING id`
      if (inserted.length === 0) return yield* new IdTaken()
      yield* sql`INSERT INTO expense_shares ${sql.insert(shares)}`
      return yield* Effect.orDie(get(me, id))
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  /**
   * Locks an expense for a change by `me`, and returns who it can involve. Call
   * it in a transaction.
   */
  const lockForChange = Effect.fnUntraced(function* (me: UserId, id: ExpenseId) {
    const { group, people } = yield* get(me, id)
    const friendId = people.find((person) => person.id !== me)?.id
    const place: ExpensePlace | undefined =
      group !== null
        ? { type: "group", groupId: group.id }
        : friendId && { type: "friend", friendId }
    if (place === undefined) return yield* Effect.die(new Error(`Expense ${id} has one person`))

    // Once they are no longer friends, the other person could not see or settle
    // the change. The same goes for someone who has left the group.
    const allowed = yield* lockPlace(me, place).pipe(
      Effect.catchTag("GroupNotFound", () => Effect.fail(new ExpenseNotFound())),
    )
    // Look again now that we hold the lock: it may have just been deleted.
    const current = yield* get(me, id)
    if (current.createdBy !== me) return yield* new NotExpenseCreator()
    const [gone] = current.leftGroup
    if (gone !== undefined) return yield* new MemberLeft({ userId: gone })
    return { current, people: allowed }
  })

  const update = Effect.fn("Expenses.update")(function* (
    me: UserId,
    change: {
      readonly id: ExpenseId
      readonly version: number
      readonly input: ExpenseInput
    },
  ) {
    const { id, version, input } = change
    return yield* Effect.gen(function* () {
      const { current, people } = yield* lockForChange(me, id)
      if (current.version !== version) return yield* new ExpenseChanged()
      const shares = yield* sharesFor(id, people, input)

      yield* sql`
        UPDATE expenses SET
          description = ${input.description},
          amount = ${input.amount},
          currency = ${input.currency},
          paid_by = ${input.paidBy},
          spent_on = ${input.spentOn},
          category = ${input.category},
          category_picked = ${input.categoryPicked},
          split_method = ${input.split.method},
          version = version + 1,
          updated_at = now()
        WHERE id = ${id}`
      yield* sql`DELETE FROM expense_shares WHERE expense_id = ${id}`
      yield* sql`INSERT INTO expense_shares ${sql.insert(shares)}`
      return yield* Effect.orDie(get(me, id))
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const remove = Effect.fn("Expenses.remove")(function* (me: UserId, id: ExpenseId) {
    yield* Effect.gen(function* () {
      yield* lockForChange(me, id)
      yield* sql`UPDATE expenses SET deleted_at = now() WHERE id = ${id}`
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const categoryPicks = Effect.fn("Expenses.categoryPicks")(function* (me: UserId) {
    const rows = yield* Effect.orDie(sql<{ description: string; category: Category }>`
      SELECT description, category FROM (
        SELECT DISTINCT ON (lower(description)) description, category, updated_at
        FROM expenses
        WHERE created_by = ${me} AND category_picked AND deleted_at IS NULL
        ORDER BY lower(description), updated_at DESC
      ) AS picks
      ORDER BY updated_at DESC
      LIMIT ${MAX_PICKS}`)
    return rows.map((row) => new CategoryPick(row))
  })

  return { get, create, update, remove, categoryPicks }
})

export class Expenses extends Context.Service<Expenses, Effect.Success<typeof make>>()(
  "@settle/server/Expenses",
) {
  static readonly layer = Layer.effect(Expenses, make)
}
