import {
  GroupDetail,
  type GroupId,
  GroupMember,
  GroupNotFound,
  GroupSummary,
  IdTaken,
  NotFriends,
  NotSettledUp,
  Person,
  PersonNotFound,
  type UserId,
} from "@settle/domain"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"
import { Balances } from "../expenses/Balances.ts"
import { Friends } from "../friends/Friends.ts"

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends
  const balances = yield* Balances

  /** People in the group now, by group. */
  const membersOf = Effect.fnUntraced(function* (groupIds: ReadonlyArray<GroupId>) {
    const members = new Map<GroupId, Array<Person>>(groupIds.map((id) => [id, []]))
    if (groupIds.length === 0) return members
    const rows = yield* Effect.orDie(sql<{
      groupId: GroupId
      id: UserId
      name: string
      image: string | null
    }>`
      SELECT group_id, users.id, users.name, users.image
      FROM group_members JOIN users ON users.id = user_id
      WHERE left_at IS NULL AND ${sql.in("group_id", groupIds)}
      ORDER BY lower(users.name), users.id`)
    for (const { groupId, ...person } of rows) members.get(groupId)?.push(new Person(person))
    return members
  })

  const memberIds = (groupId: GroupId) =>
    Effect.map(membersOf([groupId]), (members) =>
      (members.get(groupId) ?? []).map((person) => person.id),
    )

  const isMember = (userId: UserId, groupId: GroupId) =>
    sql`
      SELECT 1 FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${userId} AND left_at IS NULL`.pipe(
      Effect.orDie,
      Effect.map((rows) => rows.length > 0),
    )

  const requireMember = Effect.fnUntraced(function* (me: UserId, groupId: GroupId) {
    if (!(yield* isMember(me, groupId))) return yield* new GroupNotFound()
  })

  const lock = (groupId: GroupId) =>
    Effect.orDie(sql`SELECT 1 FROM groups WHERE id = ${groupId} FOR UPDATE`)

  const list = Effect.fn("Groups.list")(function* (me: UserId) {
    const rows = yield* Effect.orDie(sql<{ id: GroupId; name: string; hasExpenses: boolean }>`
      SELECT groups.id, groups.name,
             EXISTS (
               SELECT 1 FROM expenses WHERE group_id = groups.id AND deleted_at IS NULL
             ) AS has_expenses
      FROM groups JOIN group_members ON group_id = groups.id
      WHERE user_id = ${me} AND left_at IS NULL
      ORDER BY lower(groups.name), groups.id`)
    const members = yield* membersOf(rows.map((row) => row.id))
    const mine = yield* balances.byGroup(me)
    return rows.map(
      (row) =>
        new GroupSummary({
          ...row,
          members: members.get(row.id) ?? [],
          balances: mine.get(row.id) ?? [],
        }),
    )
  })

  const get = Effect.fn("Groups.get")(function* (me: UserId, id: GroupId) {
    const group = (yield* list(me)).find((summary) => summary.id === id)
    if (group === undefined) return yield* new GroupNotFound()
    const totals = yield* Effect.orDie(sql<{
      currency: (typeof GroupDetail.Type)["totals"][number]["currency"]
      amount: bigint
    }>`
      SELECT currency, sum(amount)::bigint AS amount FROM expenses
      WHERE group_id = ${id} AND deleted_at IS NULL
      GROUP BY currency ORDER BY currency`)
    const members = yield* Effect.forEach(group.members, (person) =>
      Effect.map(
        friends.relationshipWith(me, person.id),
        (relationship) => new GroupMember({ person, relationship }),
      ),
    )
    return new GroupDetail({
      id: group.id,
      name: group.name,
      members,
      balances: group.balances,
      debts: yield* balances.debtsIn(id),
      totals: totals.map(({ currency, amount }) => ({ currency, amount: Number(amount) })),
      hasExpenses: group.hasExpenses,
    })
  })

  /** Adds friends of `me`. Anyone who was a member before comes back. */
  const insertMembers = Effect.fnUntraced(function* (
    me: UserId,
    groupId: GroupId,
    people: ReadonlyArray<UserId>,
  ) {
    for (const userId of people) {
      if (!(yield* friends.areFriends(me, userId))) return yield* new NotFriends()
    }
    for (const userId of people) {
      yield* Effect.orDie(sql`
        INSERT INTO group_members (group_id, user_id) VALUES (${groupId}, ${userId})
        ON CONFLICT (group_id, user_id) DO UPDATE SET left_at = NULL`)
    }
  })

  const create = Effect.fn("Groups.create")(function* (
    me: UserId,
    group: { readonly id: GroupId; readonly name: string; readonly members: ReadonlyArray<UserId> },
  ) {
    const { id, name, members } = group
    return yield* Effect.gen(function* () {
      const inserted = yield* sql`
        INSERT INTO groups (id, name, created_by) VALUES (${id}, ${name}, ${me})
        ON CONFLICT (id) DO NOTHING
        RETURNING id`
      if (inserted.length === 0) {
        // Either a retry of something we already saved, or an id clash.
        const [mine] = yield* sql`SELECT 1 FROM groups WHERE id = ${id} AND created_by = ${me}`
        if (mine === undefined) return yield* new IdTaken()
      } else {
        yield* sql`INSERT INTO group_members (group_id, user_id) VALUES (${id}, ${me})`
        yield* insertMembers(
          me,
          id,
          members.filter((userId) => userId !== me),
        )
      }
      // Fails only for a late retry, after you have already left the group.
      return yield* get(me, id).pipe(
        Effect.catchTag("GroupNotFound", () => Effect.fail(new IdTaken())),
      )
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const addMembers = Effect.fn("Groups.addMembers")(function* (
    me: UserId,
    id: GroupId,
    people: ReadonlyArray<UserId>,
  ) {
    return yield* Effect.gen(function* () {
      yield* lock(id)
      yield* requireMember(me, id)
      const current = yield* memberIds(id)
      yield* insertMembers(
        me,
        id,
        people.filter((userId) => !current.includes(userId)),
      )
      return yield* get(me, id)
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const removeMember = Effect.fn("Groups.removeMember")(function* (
    me: UserId,
    id: GroupId,
    userId: UserId,
  ) {
    yield* Effect.gen(function* () {
      // Waits for any expense being saved in this group, then checks.
      yield* lock(id)
      yield* requireMember(me, id)
      if (!(yield* isMember(userId, id))) return yield* new PersonNotFound()
      const debts = yield* balances.debtsIn(id)
      if (debts.some((debt) => debt.debtor === userId || debt.creditor === userId)) {
        return yield* new NotSettledUp()
      }
      yield* sql`
        UPDATE group_members SET left_at = now() WHERE group_id = ${id} AND user_id = ${userId}`
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  return {
    list,
    get,
    create,
    addMembers,
    /** Removes someone, or leaves when it is yourself. */
    removeMember,
    isMember,
    requireMember,
    memberIds,
    /**
     * Makes other changes to the group's money and members wait until this
     * transaction ends. Call it first. To lock several groups, go in id order.
     */
    lock,
  }
})

export class Groups extends Context.Service<Groups, Effect.Success<typeof make>>()(
  "@settle/server/Groups",
) {
  static readonly layer = Layer.effect(Groups, make)
}
