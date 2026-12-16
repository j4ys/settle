import { Balance, type Currency, type UserId } from "@settle/domain"
import { Context, Effect, Layer } from "effect"
import { SqlClient } from "effect/sql"

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  /**
   * What everyone owes `me`, by person. Amounts are negative when I owe them.
   * People and currencies that are settled do not appear.
   */
  const withEveryone = Effect.fn("Balances.withEveryone")(function* (me: UserId) {
    const rows = yield* Effect.orDie(sql<{ person: UserId; currency: Currency; amount: bigint }>`
      SELECT person, currency, sum(amount)::bigint AS amount
      FROM (
        SELECT debtor AS person, currency, amount FROM debts WHERE creditor = ${me}
        UNION ALL
        SELECT creditor AS person, currency, -amount FROM debts WHERE debtor = ${me}
      ) AS both_directions
      GROUP BY person, currency
      HAVING sum(amount) <> 0
      ORDER BY currency`)

    const balances = new Map<UserId, Array<Balance>>()
    for (const { person, currency, amount } of rows) {
      const list = balances.get(person) ?? []
      list.push(new Balance({ currency, amount: Number(amount) }))
      balances.set(person, list)
    }
    return balances
  })

  const between = (me: UserId, other: UserId) =>
    Effect.map(withEveryone(me), (balances) => balances.get(other) ?? [])

  return {
    withEveryone,
    /** What `other` owes `me`. Empty when the two are settled up. */
    between,
  }
})

export class Balances extends Context.Service<Balances, Effect.Success<typeof make>>()(
  "@settle/server/Balances",
) {
  static readonly layer = Layer.effect(Balances, make)
}
