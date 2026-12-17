import { randomUUID } from "node:crypto"
import { assert, layer } from "@effect/vitest"
import { ExpenseId, type ExpenseInput, Split, type UserId } from "@settle/domain"
import { Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { TestApp } from "./support/TestApp.ts"

const decodeSplit = Schema.decodeUnknownSync(Split)
const equally = (...people: ReadonlyArray<{ me: { id: UserId } }>) =>
  decodeSplit({ method: "equal", people: people.map((person) => person.me.id) })

const newId = () => ExpenseId.make(randomUUID())

/** Asha and Ben are friends. Chen knows nobody. */
const people = Effect.gen(function* () {
  const app = yield* TestApp
  const [asha, ben, chen] = yield* Effect.all([
    app.signUp("Asha"),
    app.signUp("Ben"),
    app.signUp("Chen"),
  ])
  type Someone = typeof asha

  const befriend = (one: Someone, other: Someone) =>
    Effect.gen(function* () {
      yield* one.api.friends.sendRequest({ payload: { friendCode: other.me.friendCode } })
      yield* other.api.friends.sendRequest({ payload: { friendCode: one.me.friendCode } })
    })
  yield* befriend(asha, ben)

  /** An expense of ₹360 paid by Ben and split equally, unless told otherwise. */
  const coffee = (changes: Partial<ExpenseInput> = {}): ExpenseInput => ({
    description: "Coffee",
    amount: 360_00,
    currency: "INR",
    paidBy: ben.me.id,
    spentOn: "2026-12-10",
    category: "food",
    categoryPicked: false,
    split: equally(asha, ben),
    ...changes,
  })
  const add = (by: Someone, friend: Someone, input: ExpenseInput, id = newId()) =>
    by.api.expenses.create({
      payload: { id, place: { type: "friend", friendId: friend.me.id }, ...input },
    })

  /** What `other` owes `person`, such as `{ INR: -18000 }`. */
  const balance = (person: Someone, other: Someone) =>
    Effect.map(person.api.people.get({ params: { userId: other.me.id } }), ({ balances }) =>
      Object.fromEntries(balances.map(({ currency, amount }) => [currency, amount])),
    )
  return { asha, ben, chen, befriend, coffee, add, balance }
})

layer(TestApp.layer)("Expenses", (it) => {
  it.effect("look the same to both friends, with opposite balances", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const created = yield* add(asha, ben, coffee())
      assert.deepStrictEqual(
        created.shares.map(({ userId, amount }) => [userId, amount]),
        [
          [asha.me.id, 180_00],
          [ben.me.id, 180_00],
        ],
      )
      assert.strictEqual(created.spentOn, "2026-12-10")
      assert.strictEqual(created.createdBy, asha.me.id)

      const seenByBen = yield* ben.api.expenses.get({ params: { id: created.id } })
      assert.deepStrictEqual(seenByBen, created)
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -180_00 })
      assert.deepStrictEqual(yield* balance(ben, asha), { INR: 180_00 })
    }),
  )

  it.effect("add up per currency, and currencies never mix", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const custom = decodeSplit({
        method: "custom",
        shares: [
          { userId: asha.me.id, amount: 499_00 },
          { userId: ben.me.id, amount: 500_00 },
        ],
      })
      const percentage = decodeSplit({
        method: "percentage",
        shares: [
          { userId: asha.me.id, basisPoints: 2_500 },
          { userId: ben.me.id, basisPoints: 7_500 },
        ],
      })
      yield* add(asha, ben, coffee()) // Asha owes 180
      yield* add(asha, ben, coffee({ amount: 999_00, paidBy: asha.me.id, split: custom })) // Ben owes 500
      yield* add(ben, asha, coffee({ amount: 40_00, currency: "EUR", split: percentage })) // Asha owes €10

      assert.deepStrictEqual(yield* balance(asha, ben), { INR: 320_00, EUR: -10_00 })
      assert.deepStrictEqual(yield* balance(ben, asha), { INR: -320_00, EUR: 10_00 })
    }),
  )

  it.effect("let the payer be left out, or pay only for themselves", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const forAsha = yield* add(ben, asha, coffee({ split: equally(asha) }))
      assert.strictEqual(forAsha.shares.length, 1)
      assert.strictEqual(forAsha.people.length, 2)
      yield* add(ben, asha, coffee({ split: equally(ben) }))
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -360_00 })
    }),
  )

  it.effect("tell settled up apart from no expenses yet", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      const friend = Effect.map(asha.api.friends.overview(), ({ friends }) => friends[0])
      assert.deepInclude(yield* friend, { balances: [], hasExpenses: false })
      yield* add(asha, ben, coffee({ paidBy: ben.me.id }))
      yield* add(asha, ben, coffee({ paidBy: asha.me.id }))
      assert.deepInclude(yield* friend, { balances: [], hasExpenses: true })
    }),
  )

  it.effect("are saved once when a request is retried, even at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const id = newId()
      const results = yield* Effect.all(
        Array.from({ length: 5 }, () => add(asha, ben, coffee(), id)),
        { concurrency: "unbounded" },
      )
      for (const result of results) assert.deepStrictEqual(result, results[0])
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -180_00 })
    }),
  )

  it.effect("cannot reuse the id of someone else's expense", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, befriend, coffee, add } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      yield* befriend(ben, chen)
      const input = coffee({ split: equally(ben, chen) })
      const error = yield* Effect.flip(add(chen, ben, input, id))
      assert.strictEqual(error._tag, "IdTaken")
    }),
  )

  it.effect("are only for friends, and only about the two of them", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, coffee, add } = yield* people
      const withStranger = add(
        asha,
        chen,
        coffee({ paidBy: asha.me.id, split: equally(asha, chen) }),
      )
      assert.strictEqual((yield* Effect.flip(withStranger))._tag, "NotFriends")

      for (const input of [
        coffee({ paidBy: chen.me.id }),
        coffee({ split: equally(asha, ben, chen) }),
      ]) {
        const error = yield* Effect.flip(add(asha, ben, input))
        assert.strictEqual(error._tag, "NotAParticipant")
      }
      const withYourself = add(asha, asha, coffee({ paidBy: asha.me.id, split: equally(asha) }))
      assert.strictEqual((yield* Effect.flip(withYourself))._tag, "NotFriends")
    }),
  )

  it.effect("must have a split that adds up", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      const split = decodeSplit({
        method: "custom",
        shares: [{ userId: asha.me.id, amount: 359_99 }],
      })
      const error = yield* Effect.flip(add(asha, ben, coffee({ split })))
      assert.deepInclude(error, { _tag: "SplitDoesNotAddUp", expected: 360_00, actual: 359_99 })
    }),
  )

  it.effect("are refused when a field makes no sense", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const { asha, ben, coffee } = yield* people
      const send = (changes: object) =>
        app.send("/api/expenses", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: asha.cookie },
          body: JSON.stringify({
            id: newId(),
            place: { type: "friend", friendId: ben.me.id },
            ...coffee(),
            ...changes,
          }),
        })
      assert.strictEqual((yield* send({})).status, 200)
      for (const changes of [
        { amount: 0 },
        { amount: -100 },
        { amount: 10.5 },
        { amount: 100_000_000_001 },
        { currency: "XXX" },
        { description: "" },
        { description: "   " },
        { spentOn: "2026-02-30" },
      ]) {
        const { status } = yield* send(changes)
        assert.strictEqual(status, 400, JSON.stringify(changes))
      }
    }),
  )

  it.effect("are invisible to everyone else", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, befriend, coffee, add } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      // Being a friend of one of them is not enough.
      yield* befriend(chen, ben)
      const errors = [
        yield* Effect.flip(chen.api.expenses.get({ params: { id } })),
        yield* Effect.flip(chen.api.expenses.delete({ params: { id } })),
        yield* Effect.flip(
          chen.api.expenses.update({ params: { id }, payload: { version: 1, ...coffee() } }),
        ),
      ]
      for (const error of errors) assert.strictEqual(error._tag, "ExpenseNotFound")
      const list = chen.api.people.history({ params: { userId: asha.me.id }, query: {} })
      assert.strictEqual((yield* Effect.flip(list))._tag, "PersonNotFound")
    }),
  )
})

layer(TestApp.layer)("Changing an expense", (it) => {
  it.effect("updates the shares and the balance", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const { id, version } = yield* add(asha, ben, coffee())
      const updated = yield* asha.api.expenses.update({
        params: { id },
        payload: {
          version,
          ...coffee({ description: "Lunch", amount: 500_00, split: equally(asha) }),
        },
      })
      assert.deepInclude(updated, { description: "Lunch", amount: 500_00, version: version + 1 })
      assert.strictEqual(updated.shares.length, 1)
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -500_00 })
    }),
  )

  it.effect("is only for the person who added it, not the one who paid", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const { id, version, paidBy } = yield* add(asha, ben, coffee())
      assert.strictEqual(paidBy, ben.me.id)
      const errors = [
        yield* Effect.flip(
          ben.api.expenses.update({ params: { id }, payload: { version, ...coffee() } }),
        ),
        yield* Effect.flip(ben.api.expenses.delete({ params: { id } })),
      ]
      for (const error of errors) assert.strictEqual(error._tag, "NotExpenseCreator")
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -180_00 })
    }),
  )

  it.effect("never overwrites a newer version", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      // A single attempt rarely overlaps, so try many times.
      for (let version = 1; version <= 25; version++) {
        const edits = yield* Effect.all(
          [100_00, 200_00, 300_00].map((amount) =>
            asha.api.expenses
              .update({ params: { id }, payload: { version, ...coffee({ amount }) } })
              .pipe(
                Effect.map((expense) => expense.amount),
                Effect.catchTag("ExpenseChanged", () => Effect.succeed("refused" as const)),
              ),
          ),
          { concurrency: "unbounded" },
        )
        const [saved, ...others] = edits.filter((edit) => edit !== "refused")
        assert.deepStrictEqual(others, [])
        const now = yield* asha.api.expenses.get({ params: { id } })
        assert.strictEqual(now.amount, saved)
        assert.strictEqual(now.version, version + 1)
      }
    }),
  )

  it.effect("keeps the expense as it was when the new split is wrong", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, coffee, add } = yield* people
      const before = yield* add(asha, ben, coffee())
      const error = yield* Effect.flip(
        asha.api.expenses.update({
          params: { id: before.id },
          payload: { version: before.version, ...coffee({ split: equally(asha, chen) }) },
        }),
      )
      assert.strictEqual(error._tag, "NotAParticipant")
      const after = yield* asha.api.expenses.get({ params: { id: before.id } })
      assert.deepStrictEqual(after, before)
    }),
  )

  it.effect("by deleting it takes it out of the history and the balance", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add, balance } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      yield* asha.api.expenses.delete({ params: { id } })
      assert.deepStrictEqual(yield* balance(ben, asha), {})
      const error = yield* Effect.flip(ben.api.expenses.get({ params: { id } }))
      assert.strictEqual(error._tag, "ExpenseNotFound")
      const history = yield* ben.api.people.history({
        params: { userId: asha.me.id },
        query: {},
      })
      assert.deepStrictEqual(history.entries, [])
      // A late retry of the original request must not bring it back.
      const retry = yield* Effect.flip(add(asha, ben, coffee(), id))
      assert.strictEqual(retry._tag, "IdTaken")
    }),
  )
})

layer(TestApp.layer)("Expense history", (it) => {
  it.effect("is newest first and comes in pages without gaps or repeats", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      // 70 expenses over 7 days, so many share a date. Added oldest first.
      for (let n = 0; n < 70; n++) {
        const spentOn = `2026-12-${String(1 + Math.floor(n / 10)).padStart(2, "0")}`
        yield* add(asha, ben, coffee({ description: `Expense ${n}`, spentOn }))
      }
      const seen: Array<string> = []
      const sizes: Array<number> = []
      let before: ExpenseId | undefined
      let hasMore = true
      while (hasMore) {
        const page = yield* ben.api.people.history({
          params: { userId: asha.me.id },
          query: before === undefined ? {} : { before },
        })
        const expenses = page.entries.flatMap((entry) =>
          entry.type === "expense" ? [entry.expense] : [],
        )
        seen.push(...expenses.map((expense) => expense.description))
        sizes.push(page.entries.length)
        before = expenses.at(-1)?.id
        hasMore = page.hasMore
      }
      assert.deepStrictEqual(sizes, [30, 30, 10])
      assert.deepStrictEqual(
        seen,
        Array.from({ length: 70 }, (_, n) => `Expense ${69 - n}`),
      )
    }),
  )
})

layer(TestApp.layer)("Removing a friend", (it) => {
  it.effect("is possible only once you are settled up", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      const remove = ben.api.friends.remove({ params: { userId: asha.me.id } })
      assert.strictEqual((yield* Effect.flip(remove))._tag, "NotSettledUp")
      yield* asha.api.expenses.delete({ params: { id } })
      yield* remove
    }),
  )

  it.effect("freezes the expenses you shared", () =>
    Effect.gen(function* () {
      const { asha, ben, coffee, add } = yield* people
      const { id, version } = yield* add(asha, ben, coffee({ paidBy: ben.me.id }))
      yield* add(asha, ben, coffee({ paidBy: asha.me.id }))
      yield* ben.api.friends.remove({ params: { userId: asha.me.id } })
      const errors = [
        yield* Effect.flip(
          asha.api.expenses.update({ params: { id }, payload: { version, ...coffee() } }),
        ),
        yield* Effect.flip(asha.api.expenses.delete({ params: { id } })),
      ]
      for (const error of errors) assert.strictEqual(error._tag, "NotFriends")
    }),
  )

  it.effect("cannot slip past an expense being added at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, befriend, coffee, add, balance } = yield* people
      for (let attempt = 0; attempt < 25; attempt++) {
        const id = newId()
        const [added, removed] = yield* Effect.all(
          [
            Effect.result(add(asha, ben, coffee(), id)),
            Effect.result(ben.api.friends.remove({ params: { userId: asha.me.id } })),
          ],
          { concurrency: "unbounded" },
        )
        // Exactly one of them wins. Both would leave a debt between strangers.
        assert.notStrictEqual(added._tag, removed._tag)
        if (added._tag === "Success") {
          assert.deepStrictEqual(yield* balance(asha, ben), { INR: -180_00 })
          yield* asha.api.expenses.delete({ params: { id } })
        } else {
          yield* befriend(asha, ben)
        }
      }
    }),
  )
})

layer(TestApp.layer)("The database", (it) => {
  it.effect("refuses shares that do not add up, whatever the code does", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const { asha, ben, coffee, add, balance } = yield* people
      const { id } = yield* add(asha, ben, coffee())
      for (const statement of [
        sql`UPDATE expenses SET amount = amount + 1 WHERE id = ${id}`,
        sql`UPDATE expense_shares SET amount = amount + 1 WHERE expense_id = ${id}`,
        sql`DELETE FROM expense_shares WHERE expense_id = ${id}`,
      ]) {
        const error = yield* Effect.flip(statement)
        assert.strictEqual(error._tag, "SqlError")
      }
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -180_00 })
    }),
  )
})
