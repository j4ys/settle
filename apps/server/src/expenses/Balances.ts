import { Balance, type Currency, Debt, type GroupId, type UserId } from "@settle/domain"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"

/** Collects rows into lists of balances, by person or by group. */
const groupBy = <K>(
  rows: ReadonlyArray<{ readonly key: K; readonly currency: Currency; readonly amount: bigint }>,
): Map<K, ReadonlyArray<Balance>> => {
  const lists = new Map<K, Array<Balance>>()
  for (const { key, currency, amount } of rows) {
    const list = lists.get(key) ?? []
    list.push(new Balance({ currency, amount: Number(amount) }))
    lists.set(key, list)
  }
  return lists
}

/**
 * Every balance is worked out from expenses and payments when it is needed.
 * Amounts are positive when others owe `me`, and negative when I owe them.
 * Anything that is settled up does not appear at all.
 */
const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  /** Every debt `me` is part of, seen from my side. */
  const mine = (me: UserId) => sql`(
    SELECT group_id, debtor AS person, currency, amount FROM debts WHERE creditor = ${me}
    UNION ALL
    SELECT group_id, creditor AS person, currency, -amount FROM debts WHERE debtor = ${me}
  ) AS mine`

  const byPerson = Effect.fn("Balances.byPerson")(function* (me: UserId) {
    const rows = yield* Effect.orDie(sql<{ key: UserId; currency: Currency; amount: bigint }>`
      SELECT person AS key, currency, sum(amount)::bigint AS amount
      FROM ${mine(me)}
      GROUP BY person, currency
      HAVING sum(amount) <> 0
      ORDER BY currency`)
    return groupBy(rows)
  })

  const byGroup = Effect.fn("Balances.byGroup")(function* (me: UserId) {
    const rows = yield* Effect.orDie(sql<{ key: GroupId; currency: Currency; amount: bigint }>`
      SELECT group_id AS key, currency, sum(amount)::bigint AS amount
      FROM ${mine(me)}
      WHERE group_id IS NOT NULL
      GROUP BY group_id, currency
      HAVING sum(amount) <> 0
      ORDER BY currency`)
    return groupBy(rows)
  })

  const byPlace = Effect.fn("Balances.byPlace")(function* (me: UserId, other: UserId) {
    const rows = yield* Effect.orDie(sql<{
      key: GroupId | null
      currency: Currency
      amount: bigint
    }>`
      SELECT group_id AS key, currency, sum(amount)::bigint AS amount
      FROM ${mine(me)}
      WHERE person = ${other}
      GROUP BY group_id, currency
      HAVING sum(amount) <> 0
      ORDER BY currency`)
    return groupBy(rows)
  })

  const debtsIn = Effect.fn("Balances.debtsIn")(function* (groupId: GroupId) {
    const rows = yield* Effect.orDie(sql<{
      one: UserId
      other: UserId
      currency: Currency
      amount: bigint
    }>`
      SELECT LEAST(debtor, creditor) AS one, GREATEST(debtor, creditor) AS other, currency,
             sum(CASE WHEN debtor < creditor THEN amount ELSE -amount END)::bigint AS amount
      FROM debts
      WHERE group_id = ${groupId}
      GROUP BY one, other, currency
      HAVING sum(CASE WHEN debtor < creditor THEN amount ELSE -amount END) <> 0
      ORDER BY abs(sum(CASE WHEN debtor < creditor THEN amount ELSE -amount END)) DESC, one, other`)
    return rows.map(({ one, other, currency, amount }) => {
      const [debtor, creditor] = amount > 0n ? [one, other] : [other, one]
      return new Debt({ debtor, creditor, currency, amount: Math.abs(Number(amount)) })
    })
  })

  return {
    /** What each person owes me overall. */
    byPerson,
    /** What each group as a whole owes me. */
    byGroup,
    /** What one person owes me in each group, and one-to-one under `null`. */
    byPlace,
    /** Who owes whom in a group, largest first. */
    debtsIn,
  }
})

export class Balances extends Context.Service<Balances, Effect.Success<typeof make>>()(
  "@settle/server/Balances",
) {
  static readonly layer = Layer.effect(Balances, make)
}
