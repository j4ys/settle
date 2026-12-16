import {
  allocateSettlement,
  type GroupId,
  IdTaken,
  MemberLeft,
  NotAParticipant,
  NotFriends,
  PersonNotFound,
  Settlement,
  SettlementId,
  type SettlementInput,
  SettlementNotFound,
  UserId,
} from "@settle/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { Balances } from "../expenses/Balances.ts"
import { Friends } from "../friends/Friends.ts"
import { Groups } from "../groups/Groups.ts"

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends
  const groups = yield* Groups
  const balances = yield* Balances

  const settlementById = SqlSchema.findAll({
    Request: Schema.Struct({ me: UserId, id: SettlementId }),
    Result: Schema.Struct({ settlement: Settlement }),
    execute: ({ me, id }) => sql`
      SELECT json_build_object(
        'id', settlements.id,
        'from', json_build_object('id', payer.id, 'name', payer.name, 'image', payer.image),
        'to', json_build_object('id', payee.id, 'name', payee.name, 'image', payee.image),
        'currency', currency,
        'amount', settlements.amount,
        'paidOn', paid_on,
        'createdBy', settlements.created_by,
        'parts', (
          SELECT json_agg(
            json_build_object(
              'group', CASE WHEN groups.id IS NOT NULL
                THEN json_build_object('id', groups.id, 'name', groups.name) END,
              'amount', settlement_allocations.amount
            ) ORDER BY groups.id IS NOT NULL, lower(groups.name), groups.id
          )
          FROM settlement_allocations LEFT JOIN groups ON groups.id = group_id
          WHERE settlement_id = settlements.id
        )
      ) AS settlement
      FROM settlements
      JOIN users AS payer ON payer.id = from_user
      JOIN users AS payee ON payee.id = to_user
      WHERE settlements.id = ${id} AND deleted_at IS NULL AND ${me} IN (from_user, to_user)`,
  })

  const get = Effect.fn("Settlements.get")(function* (me: UserId, id: SettlementId) {
    const [row] = yield* Effect.orDie(settlementById({ me, id }))
    if (row === undefined) return yield* new SettlementNotFound()
    return row.settlement
  })

  /** Always groups first, in id order, and then the pair, so nobody waits in a circle. */
  const lockPlaces = Effect.fnUntraced(function* (
    one: UserId,
    other: UserId,
    groupIds: ReadonlyArray<GroupId>,
  ) {
    yield* Effect.forEach(groupIds.toSorted(), groups.lock, { discard: true })
    yield* friends.lockPair(one, other)
  })

  const create = Effect.fn("Settlements.create")(function* (
    me: UserId,
    payment: { readonly id: SettlementId; readonly input: SettlementInput },
  ) {
    const { id, input } = payment
    const { personId, paidBy, currency, scope } = input
    if (personId === me) return yield* new PersonNotFound()
    if (paidBy !== me && paidBy !== personId) {
      return yield* new NotAParticipant({ userId: paidBy })
    }
    const paidTo = paidBy === me ? personId : me

    /** The places this payment may touch, with `null` for one-to-one. */
    const findPlaces = Effect.gen(function* () {
      const shared = (yield* friends.sharedGroups(me, personId)).map((group) => group.id)
      const oneToOne = (yield* friends.areFriends(me, personId)) ? [null] : []
      switch (scope.type) {
        case "everything":
          return [...oneToOne, ...shared]
        case "oneToOne":
          return oneToOne
        case "group":
          return shared.filter((groupId) => groupId === scope.groupId)
      }
    })

    return yield* Effect.gen(function* () {
      const locked = yield* findPlaces
      yield* lockPlaces(
        me,
        personId,
        locked.filter((place) => place !== null),
      )

      // A retry of something we already saved. The debt is gone by now.
      const [saved] = yield* sql`
        SELECT 1 FROM settlements
        WHERE id = ${id} AND created_by = ${me} AND deleted_at IS NULL
          AND from_user = ${paidBy} AND to_user = ${paidTo}`
      if (saved !== undefined) return yield* Effect.orDie(get(me, id))

      // Look again now that we hold the locks: one of them may have just left.
      const places = (yield* findPlaces).filter((place) => locked.includes(place))
      if (places.length === 0) return yield* new PersonNotFound()

      const balanceIn = yield* balances.byPlace(paidTo, paidBy)
      const parts = yield* Effect.fromResult(
        allocateSettlement(
          places.map((groupId) => ({
            groupId,
            owed: balanceIn.get(groupId)?.find((item) => item.currency === currency)?.amount ?? 0,
          })),
          input.amount,
        ),
      )

      const inserted = yield* sql`
        INSERT INTO settlements ${sql.insert({
          id,
          fromUser: paidBy,
          toUser: paidTo,
          currency,
          amount: input.amount,
          paidOn: input.paidOn,
          createdBy: me,
        })}
        ON CONFLICT (id) DO NOTHING
        RETURNING id`
      if (inserted.length === 0) return yield* new IdTaken()
      for (const { groupId, amount } of parts) {
        yield* sql`
          INSERT INTO settlement_allocations (settlement_id, group_id, amount)
          VALUES (${id}, ${groupId}, ${amount})`
      }
      return yield* Effect.orDie(get(me, id))
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  const undo = Effect.fn("Settlements.undo")(function* (me: UserId, id: SettlementId) {
    yield* Effect.gen(function* () {
      const { from, to, parts } = yield* get(me, id)
      const groupIds = parts.flatMap(({ group }) => (group === null ? [] : [group.id]))
      yield* lockPlaces(from.id, to.id, groupIds)
      // Look again now that we hold the locks: the other person may have undone it.
      yield* get(me, id)

      // The debt comes back, so both people must still be able to see it.
      if (
        parts.some(({ group }) => group === null) &&
        !(yield* friends.areFriends(from.id, to.id))
      ) {
        return yield* new NotFriends()
      }
      for (const groupId of groupIds) {
        for (const userId of [from.id, to.id]) {
          if (!(yield* groups.isMember(userId, groupId))) return yield* new MemberLeft({ userId })
        }
      }
      yield* sql`UPDATE settlements SET deleted_at = now() WHERE id = ${id}`
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  return {
    get,
    create,
    /** Either of the two people can undo a payment. */
    undo,
  }
})

export class Settlements extends Context.Service<Settlements, Effect.Success<typeof make>>()(
  "@settle/server/Settlements",
) {
  static readonly layer = Layer.effect(Settlements, make)
}
