import {
  Expense,
  ExpenseChanged,
  ExpenseId,
  ExpenseIdTaken,
  type ExpenseInput,
  ExpenseNotFound,
  ExpensePage,
  NotAParticipant,
  NotExpenseCreator,
  NotFriends,
  PersonNotFound,
  splitExpense,
  UserId,
} from "@settle/domain"
import { Array as Arr, Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { Friends } from "../friends/Friends.ts"

const PAGE_SIZE = 30

const ExpenseRow = Schema.Struct({ expense: Expense })

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends

  /** One JSON object per expense, in the shape of `Expense`. */
  const selectExpense = sql`
    SELECT json_build_object(
      'id', expenses.id,
      'description', description,
      'amount', amount,
      'currency', currency,
      'paidBy', paid_by,
      'spentOn', spent_on,
      'splitMethod', split_method,
      'createdBy', created_by,
      'version', version,
      'shares', (
        SELECT json_agg(
          json_build_object(
            'userId', user_id,
            'amount', expense_shares.amount,
            'basisPoints', basis_points
          ) ORDER BY lower(users.name), users.id
        )
        FROM expense_shares JOIN users ON users.id = user_id
        WHERE expense_id = expenses.id
      ),
      'people', (
        SELECT json_agg(
          json_build_object('id', users.id, 'name', users.name, 'image', users.image)
          ORDER BY lower(users.name), users.id
        )
        FROM users WHERE users.id IN (user_a, user_b)
      )
    ) AS expense
    FROM expenses`

  const expenseById = SqlSchema.findAll({
    Request: Schema.Struct({ me: UserId, id: ExpenseId }),
    Result: ExpenseRow,
    execute: ({ me, id }) => sql`
      ${selectExpense}
      WHERE expenses.id = ${id} AND deleted_at IS NULL AND ${me} IN (user_a, user_b)`,
  })

  const expensesBetween = SqlSchema.findAll({
    Request: Schema.Struct({
      one: UserId,
      other: UserId,
      before: Schema.UndefinedOr(ExpenseId),
      limit: Schema.Int,
    }),
    Result: ExpenseRow,
    execute: ({ one, other, before, limit }) => {
      const [a, b] = [one, other].sort()
      // Deleted expenses keep their row, so `before` works even if that one is gone.
      const afterCursor =
        before === undefined
          ? sql``
          : sql`AND (spent_on, created_at, expenses.id) < (
              SELECT last.spent_on, last.created_at, last.id FROM expenses AS last
              WHERE last.id = ${before} AND last.user_a = ${a} AND last.user_b = ${b}
            )`
      return sql`
        ${selectExpense}
        WHERE user_a = ${a} AND user_b = ${b} AND deleted_at IS NULL ${afterCursor}
        ORDER BY spent_on DESC, created_at DESC, expenses.id DESC
        LIMIT ${limit}`
    },
  })

  const get = Effect.fn("Expenses.get")(function* (me: UserId, id: ExpenseId) {
    const [row] = yield* Effect.orDie(expenseById({ me, id }))
    if (row === undefined) return yield* new ExpenseNotFound()
    return row.expense
  })

  const listWith = Effect.fn("Expenses.listWith")(function* (
    me: UserId,
    friend: UserId,
    before: ExpenseId | undefined,
  ) {
    if (!(yield* friends.areFriends(me, friend))) return yield* new PersonNotFound()
    const rows = yield* Effect.orDie(
      expensesBetween({ one: me, other: friend, before, limit: PAGE_SIZE + 1 }),
    )
    return new ExpensePage({
      expenses: rows.slice(0, PAGE_SIZE).map((row) => row.expense),
      hasMore: rows.length > PAGE_SIZE,
    })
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

  const create = Effect.fn("Expenses.create")(function* (
    me: UserId,
    expense: {
      readonly id: ExpenseId
      readonly friendId: UserId
      readonly input: ExpenseInput
    },
  ) {
    const { id, friendId, input } = expense
    const shares = yield* sharesFor(id, [me, friendId], input)

    return yield* Effect.gen(function* () {
      yield* friends.lockPair(me, friendId)
      if (!(yield* friends.areFriends(me, friendId))) return yield* new NotFriends()

      const [userA, userB] = [me, friendId].sort()
      const inserted = yield* sql`
        INSERT INTO expenses ${sql.insert({
          id,
          userA,
          userB,
          description: input.description,
          amount: input.amount,
          currency: input.currency,
          paidBy: input.paidBy,
          spentOn: input.spentOn,
          splitMethod: input.split.method,
          createdBy: me,
        })}
        ON CONFLICT (id) DO NOTHING
        RETURNING id`

      if (inserted.length === 0) {
        // Either a retry of something we already saved, or an id clash.
        const [mine] = yield* sql`
          SELECT 1 FROM expenses
          WHERE id = ${id} AND created_by = ${me} AND deleted_at IS NULL
            AND user_a = ${userA} AND user_b = ${userB}`
        if (mine === undefined) return yield* new ExpenseIdTaken()
      } else {
        yield* sql`INSERT INTO expense_shares ${sql.insert(shares)}`
      }
      return yield* Effect.orDie(get(me, id))
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  /**
   * Locks an expense for a change by `me` and returns the two friends. Call it
   * in a transaction.
   */
  const lockForChange = Effect.fnUntraced(function* (me: UserId, id: ExpenseId) {
    const { people } = yield* get(me, id)
    const other = people.find((person) => person.id !== me)?.id
    if (other === undefined) return yield* Effect.die(new Error(`Expense ${id} has one person`))

    // Look again once we hold the lock: it may have just been deleted.
    yield* friends.lockPair(me, other)
    const current = yield* get(me, id)
    if (current.createdBy !== me) return yield* new NotExpenseCreator()
    // After that, the other person could no longer see or settle the change.
    if (!(yield* friends.areFriends(me, other))) return yield* new NotFriends()
    return { current, people: [me, other] }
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

  return {
    get,
    /** One page of one-to-one expenses with a friend, newest first. */
    listWith,
    create,
    update,
    remove,
  }
})

export class Expenses extends Context.Service<Expenses, Effect.Success<typeof make>>()(
  "@settle/server/Expenses",
) {
  static readonly layer = Layer.effect(Expenses, make)
}
