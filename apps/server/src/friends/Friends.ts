import {
  AlreadyFriends,
  CannotAddYourself,
  Friend,
  FriendCode,
  FriendRequest,
  FriendRequestId,
  FriendRequestNotFound,
  FriendsOverview,
  type GroupId,
  GroupRef,
  LookupResult,
  NotSettledUp,
  Person,
  PersonDetail,
  PersonNotFound,
  type SendRequestInput,
  SendRequestResult,
  UserId,
} from "@settle/domain"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema, type Statement } from "effect/sql"
import { Balances } from "../expenses/Balances.ts"
import { newFriendCode } from "./newFriendCode.ts"

const FriendRow = Schema.Struct({ ...Person.fields, hasExpenses: Schema.Boolean })

const RequestRow = Schema.Struct({
  requestId: FriendRequestId,
  fromUser: UserId,
  toUser: UserId,
  ...Person.fields,
})

const toFriendRequest = ({ requestId, id, name, image }: typeof RequestRow.Type) =>
  new FriendRequest({ id: requestId, person: new Person({ id, name, image }) })

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const balances = yield* Balances

  /** Whether two people have ever shared an expense that still exists. */
  const hasExpensesWith = (me: string, other: Statement.Fragment) => sql`(
    EXISTS (
      SELECT 1 FROM expenses
      WHERE deleted_at IS NULL
        AND user_a = LEAST(${me}::uuid, ${other}) AND user_b = GREATEST(${me}::uuid, ${other})
    ) OR EXISTS (
      SELECT 1 FROM debts
      WHERE (debtor = ${me} AND creditor = ${other}) OR (debtor = ${other} AND creditor = ${me})
    )
  )`

  const friendsOf = SqlSchema.findAll({
    Request: UserId,
    Result: FriendRow,
    execute: (me) => sql`
      SELECT users.id, users.name, users.image,
             ${hasExpensesWith(me, sql`users.id`)} AS has_expenses
      FROM friendships
      JOIN users ON users.id = CASE WHEN user_a = ${me} THEN user_b ELSE user_a END
      WHERE friendships.user_a = ${me} OR friendships.user_b = ${me}
      ORDER BY lower(users.name), users.id`,
  })

  const haveExpenses = SqlSchema.findAll({
    Request: Schema.Struct({ me: UserId, other: UserId }),
    Result: Schema.Struct({ hasExpenses: Schema.Boolean }),
    execute: ({ me, other }) =>
      sql`SELECT ${hasExpensesWith(me, sql`${other}::uuid`)} AS has_expenses`,
  })

  /** Pending requests in both directions, each with the other person's details. */
  const requestsOf = SqlSchema.findAll({
    Request: UserId,
    Result: RequestRow,
    execute: (me) => sql`
      SELECT friend_requests.id AS request_id, from_user, to_user,
             users.id, users.name, users.image
      FROM friend_requests
      JOIN users ON users.id = CASE WHEN from_user = ${me} THEN to_user ELSE from_user END
      WHERE from_user = ${me} OR to_user = ${me}
      ORDER BY friend_requests.created_at DESC`,
  })

  const personByCode = SqlSchema.findOneOption({
    Request: FriendCode,
    Result: Person,
    execute: (code) => sql`SELECT id, name, image FROM users WHERE friend_code = ${code}`,
  })

  const personById = SqlSchema.findAll({
    Request: UserId,
    Result: Person,
    execute: (id) => sql`SELECT id, name, image FROM users WHERE id = ${id}`,
  })

  const findByCode = Effect.fnUntraced(function* (code: FriendCode) {
    const person = yield* Effect.orDie(personByCode(code))
    if (Option.isNone(person)) return yield* new PersonNotFound()
    return person.value
  })

  const sharedGroups = (me: UserId, other: UserId) =>
    Effect.orDie(sql<{ id: GroupId; name: string }>`
      SELECT groups.id, groups.name
      FROM groups
      JOIN group_members AS mine
        ON mine.group_id = groups.id AND mine.user_id = ${me} AND mine.left_at IS NULL
      JOIN group_members AS theirs
        ON theirs.group_id = groups.id AND theirs.user_id = ${other} AND theirs.left_at IS NULL
      WHERE mine.user_id <> theirs.user_id
      ORDER BY lower(groups.name), groups.id`)

  /** Ids are not secret, so they only work for people you can already see. */
  const findInMyGroups = Effect.fnUntraced(function* (me: UserId, other: UserId) {
    if (other === me) return yield* new CannotAddYourself()
    const [person] = yield* Effect.orDie(personById(other))
    const shared = yield* sharedGroups(me, other)
    if (person === undefined || shared.length === 0) return yield* new PersonNotFound()
    return person
  })

  const areFriends = (one: UserId, other: UserId) => {
    const [a, b] = [one, other].sort()
    return sql`SELECT 1 FROM friendships WHERE user_a = ${a} AND user_b = ${b}`.pipe(
      Effect.orDie,
      Effect.map((rows) => rows.length > 0),
    )
  }

  const requestBetween = (one: UserId, other: UserId) =>
    sql<{ fromUser: string }>`
      SELECT from_user FROM friend_requests
      WHERE LEAST(from_user, to_user) = LEAST(${one}::uuid, ${other}::uuid)
        AND GREATEST(from_user, to_user) = GREATEST(${one}::uuid, ${other}::uuid)`.pipe(
      Effect.orDie,
      Effect.map((rows) => rows[0]),
    )

  /**
   * Makes other changes to the same pair of people wait until this transaction
   * ends. Without it, two requests that cross could both be saved, or an expense
   * could be added while the friendship is being removed.
   */
  const lockPair = (one: UserId, other: UserId) =>
    Effect.orDie(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${[one, other].sort().join()}, 0))`,
    )

  const connect = Effect.fn("Friends.connect")(function* (one: UserId, other: UserId) {
    yield* lockPair(one, other)
    const [a, b] = [one, other].sort()
    yield* Effect.orDie(sql`
      DELETE FROM friend_requests
      WHERE (from_user = ${one} AND to_user = ${other})
         OR (from_user = ${other} AND to_user = ${one})`)
    yield* Effect.orDie(sql`
      INSERT INTO friendships (user_a, user_b) VALUES (${a}, ${b}) ON CONFLICT DO NOTHING`)
  })

  const listFriends = Effect.fnUntraced(function* (me: UserId) {
    const rows = yield* Effect.orDie(friendsOf(me))
    const owed = yield* balances.byPerson(me)
    return rows.map(
      ({ hasExpenses, ...person }) =>
        new Friend({
          person: new Person(person),
          balances: owed.get(person.id) ?? [],
          hasExpenses,
        }),
    )
  })

  const relationshipWith = Effect.fnUntraced(function* (me: UserId, other: UserId) {
    if (other === me) return "self"
    if (yield* areFriends(me, other)) return "friends"
    const request = yield* requestBetween(me, other)
    if (request === undefined) return "none"
    return request.fromUser === me ? "requestSent" : "requestReceived"
  })

  const get = Effect.fn("Friends.get")(function* (me: UserId, other: UserId) {
    const relationship = yield* relationshipWith(me, other)
    const groups = yield* sharedGroups(me, other)
    const [person] = yield* Effect.orDie(personById(other))
    if (person === undefined || (relationship !== "friends" && groups.length === 0)) {
      return yield* new PersonNotFound()
    }

    const inPlaces = yield* balances.byPlace(me, other)
    const [{ hasExpenses } = { hasExpenses: false }] = yield* Effect.orDie(
      haveExpenses({ me, other }),
    )
    return new PersonDetail({
      person,
      relationship,
      balances: (yield* balances.byPerson(me)).get(other) ?? [],
      hasExpenses,
      places: [
        ...(relationship === "friends"
          ? [{ group: null, balances: inPlaces.get(null) ?? [] }]
          : []),
        ...groups.map((group) => ({
          group: new GroupRef(group),
          balances: inPlaces.get(group.id) ?? [],
        })),
      ],
    })
  })

  const overview = Effect.fn("Friends.overview")(function* (me: UserId) {
    const friends = yield* listFriends(me)
    const requests = yield* Effect.orDie(requestsOf(me))
    return new FriendsOverview({
      friends,
      incoming: requests.filter((row) => row.toUser === me).map(toFriendRequest),
      outgoing: requests.filter((row) => row.fromUser === me).map(toFriendRequest),
    })
  })

  const lookup = Effect.fn("Friends.lookup")(function* (me: UserId, code: FriendCode) {
    const person = yield* findByCode(code)
    return new LookupResult({ person, relationship: yield* relationshipWith(me, person.id) })
  })

  const sendRequest = Effect.fn("Friends.sendRequest")(function* (
    me: UserId,
    to: SendRequestInput,
  ) {
    const person =
      "friendCode" in to ? yield* findByCode(to.friendCode) : yield* findInMyGroups(me, to.userId)
    if (person.id === me) return yield* new CannotAddYourself()

    return yield* Effect.gen(function* () {
      yield* lockPair(me, person.id)
      if (yield* areFriends(me, person.id)) return yield* new AlreadyFriends()

      const existing = yield* requestBetween(me, person.id)
      if (existing?.fromUser === person.id) {
        yield* connect(me, person.id)
        return new SendRequestResult({ outcome: "friends" })
      }
      if (existing === undefined) {
        yield* Effect.orDie(
          sql`INSERT INTO friend_requests (from_user, to_user) VALUES (${me}, ${person.id})`,
        )
      }
      return new SendRequestResult({ outcome: "requested" })
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const acceptRequest = Effect.fn("Friends.acceptRequest")(function* (
    me: UserId,
    id: FriendRequestId,
  ) {
    const findSender = sql<{ fromUser: UserId }>`
      SELECT from_user FROM friend_requests WHERE id = ${id} AND to_user = ${me}`.pipe(
      Effect.orDie,
      Effect.map((rows) => rows[0]?.fromUser),
    )

    yield* Effect.gen(function* () {
      const sender = yield* findSender
      if (sender === undefined) return yield* new FriendRequestNotFound()

      // Look again once we hold the lock: the sender may have just cancelled.
      yield* lockPair(me, sender)
      if ((yield* findSender) === undefined) return yield* new FriendRequestNotFound()
      yield* connect(me, sender)
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const deleteRequest = Effect.fn("Friends.deleteRequest")(function* (
    me: UserId,
    id: FriendRequestId,
  ) {
    const deleted = yield* Effect.orDie(sql`
      DELETE FROM friend_requests
      WHERE id = ${id} AND (from_user = ${me} OR to_user = ${me})
      RETURNING id`)
    if (deleted.length === 0) return yield* new FriendRequestNotFound()
  })

  const remove = Effect.fn("Friends.remove")(function* (me: UserId, friend: UserId) {
    yield* Effect.gen(function* () {
      // Waits for any expense being saved between the two, then checks.
      yield* lockPair(me, friend)
      if (!(yield* areFriends(me, friend))) return yield* new PersonNotFound()
      if ((yield* balances.byPlace(me, friend)).size > 0) return yield* new NotSettledUp()

      const [a, b] = [me, friend].sort()
      yield* sql`DELETE FROM friendships WHERE user_a = ${a} AND user_b = ${b}`
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const replaceFriendCode = Effect.fn("Friends.replaceFriendCode")(function* (me: UserId) {
    const friendCode = newFriendCode()
    yield* Effect.orDie(sql`
      UPDATE users SET friend_code = ${friendCode}, updated_at = now() WHERE id = ${me}`)
    return friendCode
  })

  return {
    overview,
    get,
    lookup,
    sendRequest,
    acceptRequest,
    /** Declines an incoming request, or cancels an outgoing one. */
    deleteRequest,
    remove,
    replaceFriendCode,
    /** Makes two people friends and drops any request between them. Call it in a transaction. */
    connect,
    areFriends,
    relationshipWith,
    /** Groups that both people are in now. */
    sharedGroups,
    /** Call it in a transaction, before reading anything the change depends on. */
    lockPair,
  }
})

export class Friends extends Context.Service<Friends, Effect.Success<typeof make>>()(
  "@settle/server/Friends",
) {
  static readonly layer = Layer.effect(Friends, make)
}
