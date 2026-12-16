import {
  type GroupId,
  HistoryEntry,
  type HistoryEntryId,
  HistoryPage,
  PersonNotFound,
  type UserId,
} from "@settle/domain"
import { Context, Effect, Layer, Schema } from "effect"
import { SqlClient, type Statement } from "effect/sql"
import { expenseJson } from "../expenses/expenseJson.ts"
import { Friends } from "../friends/Friends.ts"
import { Groups } from "../groups/Groups.ts"

const PAGE_SIZE = 30

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ entry: HistoryEntry })))

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends
  const groups = yield* Groups

  /**
   * One page of expenses and payments together. `payments` is a query for the
   * rows `(id, amount)` to show. A negative amount means the
   * payment worked the other way round in that place.
   */
  const page = Effect.fnUntraced(function* (options: {
    readonly expenses: Statement.Fragment
    readonly payments: Statement.Fragment
    readonly before: HistoryEntryId | undefined
  }) {
    // Deleted entries keep their row, so `before` works even if that one is gone.
    const afterCursor =
      options.before === undefined
        ? sql``
        : sql`WHERE (day, created_at, id) < (
            SELECT day, created_at, id FROM (
              SELECT spent_on AS day, created_at, id FROM expenses WHERE id = ${options.before}
              UNION ALL
              SELECT paid_on, created_at, id FROM settlements WHERE id = ${options.before}
            ) AS last
            LIMIT 1
          )`
    const rows = yield* sql`
      WITH payments AS (${options.payments}),
      page AS (
        SELECT * FROM (
          SELECT 'expense' AS type, spent_on AS day, created_at, id
          FROM expenses WHERE deleted_at IS NULL AND ${options.expenses}
          UNION ALL
          SELECT 'payment', settlements.paid_on, settlements.created_at, settlements.id
          FROM payments JOIN settlements ON settlements.id = payments.id
          WHERE settlements.deleted_at IS NULL
        ) AS entries
        ${afterCursor}
        ORDER BY day DESC, created_at DESC, id DESC
        LIMIT ${PAGE_SIZE + 1}
      )
      SELECT CASE page.type
        WHEN 'expense' THEN (
          SELECT json_build_object('type', 'expense', 'expense', ${expenseJson(sql)})
          FROM expenses WHERE expenses.id = page.id
        )
        ELSE (
          SELECT json_build_object('type', 'payment', 'payment', json_build_object(
            'id', settlements.id,
            'from', json_build_object('id', payer.id, 'name', payer.name, 'image', payer.image),
            'to', json_build_object('id', payee.id, 'name', payee.name, 'image', payee.image),
            'currency', settlements.currency,
            'amount', abs(payments.amount),
            'paidOn', settlements.paid_on,
            'coversSeveralPlaces', (
              SELECT count(*) > 1 FROM settlement_allocations
              WHERE settlement_id = settlements.id
            )
          ))
          FROM payments
          JOIN settlements ON settlements.id = payments.id
          JOIN users AS payer
            ON payer.id = CASE WHEN payments.amount > 0 THEN from_user ELSE to_user END
          JOIN users AS payee
            ON payee.id = CASE WHEN payments.amount > 0 THEN to_user ELSE from_user END
          WHERE payments.id = page.id
        )
      END AS entry
      FROM page
      ORDER BY day DESC, created_at DESC, id DESC`
    const entries = (yield* decodeRows(rows)).map((row) => row.entry)
    return new HistoryPage({
      entries: entries.slice(0, PAGE_SIZE),
      hasMore: entries.length > PAGE_SIZE,
    })
  }, Effect.orDie)

  const withPerson = Effect.fn("History.withPerson")(function* (
    me: UserId,
    other: UserId,
    before: HistoryEntryId | undefined,
  ) {
    const connected =
      (yield* friends.areFriends(me, other)) || (yield* friends.sharedGroups(me, other)).length > 0
    if (!connected) return yield* new PersonNotFound()
    const [a, b] = [me, other].sort()
    return yield* page({
      expenses: sql`user_a = ${a} AND user_b = ${b}`,
      payments: sql`
        SELECT id, amount FROM settlements
        WHERE (from_user = ${me} AND to_user = ${other})
           OR (from_user = ${other} AND to_user = ${me})`,
      before,
    })
  })

  const ofGroup = Effect.fn("History.ofGroup")(function* (
    me: UserId,
    groupId: GroupId,
    before: HistoryEntryId | undefined,
  ) {
    yield* groups.requireMember(me, groupId)
    return yield* page({
      expenses: sql`group_id = ${groupId}`,
      payments: sql`
        SELECT settlement_id AS id, amount FROM settlement_allocations
        WHERE group_id = ${groupId}`,
      before,
    })
  })

  return {
    /** One-to-one expenses, and every payment between the two. */
    withPerson,
    /** A group's expenses, and the part of each payment that applies to it. */
    ofGroup,
  }
})

export class History extends Context.Service<History, Effect.Success<typeof make>>()(
  "@settle/server/History",
) {
  static readonly layer = Layer.effect(History, make)
}
