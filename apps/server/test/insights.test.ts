import { assert, layer } from "@effect/vitest"
import { Effect } from "effect"
import { TestApp } from "./support/TestApp.ts"
import { describeEntry, expenseInput, world } from "./support/world.ts"

type World = Effect.Success<typeof world>
type Someone = World["asha"]

const today = "2026-12-17"
const dashboard = (person: Someone, date = today) =>
  person.api.insights.dashboard({ query: { today: date } })

layer(TestApp.layer)("Insights", (it) => {
  it.effect("start empty", () =>
    Effect.gen(function* () {
      const { asha } = yield* world
      const home = yield* dashboard(asha)
      assert.deepStrictEqual(
        { ...home },
        {
          balances: [],
          hasExpenses: false,
          recent: [],
          spending: [],
          recap: null,
          awards: null,
        },
      )
    }),
  )

  it.effect("need a login", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const visitor = yield* app.client()
      const error = yield* Effect.flip(visitor.insights.dashboard({ query: { today } }))
      assert.strictEqual(error._tag, "Unauthorized")
    }),
  )

  it.effect("list balances largest first, with the day they started", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, spend, pay } = yield* world
      const add = (friend: Someone, amount: number, spentOn: string) =>
        spend(asha, friend, { amount, paidBy: asha, between: [friend], spentOn })

      // Settled on 5 October, so only what came later counts.
      yield* add(ben, 10_000, "2026-09-01")
      yield* pay(ben, asha, 10_000, { paidOn: "2026-10-05" })
      yield* add(ben, 3_000, "2026-11-02")
      yield* add(ben, 2_000, "2026-12-01")
      // Paying a part does not make it newer.
      yield* add(chen, 9_000, "2026-08-20")
      yield* pay(chen, asha, 1_000, { paidOn: "2026-12-02" })

      const summary = (home: Effect.Success<ReturnType<typeof dashboard>>) =>
        home.balances.map(({ person, amount, since }) => [person.name, amount, since])
      assert.deepStrictEqual(summary(yield* dashboard(asha)), [
        ["Chen", 8_000, "2026-08-20"],
        ["Ben", 5_000, "2026-11-02"],
      ])
      assert.deepStrictEqual(summary(yield* dashboard(ben)), [["Asha", -5_000, "2026-11-02"]])
    }),
  )

  it.effect("count from the day the debt changed direction", () =>
    Effect.gen(function* () {
      const { asha, ben, spend, pay } = yield* world
      const add = (paidBy: Someone, owes: Someone, amount: number, spentOn: string) =>
        spend(asha, ben, { amount, paidBy, between: [owes], spentOn })
      yield* add(asha, ben, 1_000, "2026-07-01")
      yield* add(ben, asha, 4_000, "2026-12-10")
      const [balance] = (yield* dashboard(asha)).balances
      assert.deepStrictEqual([balance?.amount, balance?.since], [-3_000, "2026-12-10"])

      yield* pay(asha, ben, 3_000, { paidOn: "2026-12-12" })
      const { awards } = yield* dashboard(asha)
      assert.deepStrictEqual(
        awards?.list.map((award) => (award.type === "fastestToSettle" ? award.days : award.type)),
        [2],
      )
    }),
  )

  it.effect("include group members who are not friends, and leave out what cancels out", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, newGroup, spend } = yield* world
      const group = yield* newGroup("Trip", ben, chen)
      yield* spend(ben, group.id, { amount: 4_000, paidBy: ben, between: [chen] })
      yield* spend(asha, group.id, { amount: 500, paidBy: asha, between: [ben] })
      yield* spend(asha, ben, { amount: 500, paidBy: ben, between: [asha] })

      const home = yield* dashboard(chen)
      assert.deepStrictEqual(
        home.balances.map(({ person, amount }) => [person.name, amount]),
        [["Ben", -4_000]],
      )
      const mine = yield* dashboard(asha)
      assert.deepStrictEqual(mine.balances, [])
      assert.isTrue(mine.hasExpenses)
    }),
  )

  it.effect("show the latest additions, whatever day they happened", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend, pay } = yield* world
      const group = yield* newGroup("Trip", ben, chen)
      const other = yield* newGroup("Other", diego)
      yield* spend(asha, ben, {
        amount: 900,
        paidBy: asha,
        between: [ben],
        description: "Late night",
        spentOn: "2026-12-16",
      })
      yield* spend(ben, group.id, {
        amount: 800,
        paidBy: ben,
        between: [chen],
        description: "Old lunch",
        spentOn: "2026-10-01",
      })
      yield* pay(chen, ben, 300, { paidOn: "2026-10-02" })
      yield* spend(diego, other.id, {
        amount: 700,
        paidBy: diego,
        between: [asha],
        description: "Secret",
      })

      const recent = (person: Someone) =>
        Effect.map(dashboard(person), (home) => home.recent.map(describeEntry))
      assert.deepStrictEqual(yield* recent(asha), [
        "Secret",
        "Chen -> Ben 300",
        "Old lunch",
        "Late night",
      ])
      // Chen sees only what happens in the shared group.
      assert.deepStrictEqual(yield* recent(chen), ["Chen -> Ben 300", "Old lunch"])
      assert.deepStrictEqual(yield* recent(diego), ["Secret"])
    }),
  )

  it.effect("add up your own share by month, place and category", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend } = yield* world
      const group = yield* newGroup("Flat", ben)
      const both = { paidBy: ben, between: [asha, ben] }
      yield* spend(asha, group.id, { ...both, amount: 1_000, spentOn: "2026-12-01" })
      yield* spend(asha, group.id, { ...both, amount: 3_000, spentOn: "2026-12-31" })
      yield* spend(asha, ben, {
        ...both,
        amount: 600,
        spentOn: "2026-06-01",
        category: "travel",
        currency: "EUR",
      })
      // Too old, in the future, or not for Asha.
      yield* spend(asha, ben, { ...both, amount: 600, spentOn: "2026-05-31" })
      yield* spend(asha, ben, { ...both, amount: 600, spentOn: "2027-01-01" })
      yield* spend(asha, ben, { amount: 600, paidBy: asha, between: [ben] })

      const { spending } = yield* dashboard(asha)
      assert.deepStrictEqual(
        spending.map((row) => [
          row.month,
          row.currency,
          row.category,
          row.group?.name ?? null,
          row.amount,
          row.expenses,
        ]),
        [
          ["2026-06", "EUR", "travel", null, 300, 1],
          ["2026-12", "INR", "food", "Flat", 2_000, 2],
        ],
      )
    }),
  )

  it.effect("list the expenses of a month, also from a group you left", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, pay } = yield* world
      const group = yield* newGroup("Flat", ben)
      yield* spend(asha, group.id, {
        amount: 1_000,
        paidBy: asha,
        between: [asha, ben],
        description: "Lamp",
        spentOn: "2026-11-30",
      })
      yield* spend(asha, ben, { amount: 500, paidBy: ben, between: [ben], spentOn: "2026-11-05" })
      yield* spend(asha, ben, {
        amount: 400,
        paidBy: ben,
        between: [asha, ben],
        description: "Tea",
        spentOn: "2026-12-01",
      })
      yield* pay(ben, asha, 500, { scope: { type: "group", groupId: group.id } })
      yield* ben.api.groups.removeMember({ params: { id: group.id, userId: ben.me.id } })

      const items = (person: Someone, month: string) =>
        Effect.map(person.api.insights.spending({ params: { month } }), (list) =>
          list.map(({ description, amount, canOpen }) => [description, amount, canOpen]),
        )
      assert.deepStrictEqual(yield* items(ben, "2026-11"), [
        ["Lamp", 500, false],
        ["Dinner", 500, true],
      ])
      assert.deepStrictEqual(yield* items(asha, "2026-11"), [["Lamp", 500, true]])
      const { spending } = yield* dashboard(ben)
      assert.strictEqual(
        spending
          .filter(({ month }) => month === "2026-11")
          .reduce((sum, { amount }) => sum + amount, 0),
        1_000,
      )
    }),
  )

  it.effect("recap a group", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend } = yield* world
      const group = yield* newGroup("Goa", ben, chen)
      const recap = (person: Someone) => person.api.groups.recap({ params: { id: group.id } })
      assert.strictEqual((yield* Effect.flip(recap(asha)))._tag, "NothingToRecap")

      const everyone = [asha, ben, chen]
      yield* spend(ben, group.id, {
        amount: 9_000,
        paidBy: ben,
        between: everyone,
        description: "Villa",
        spentOn: "2026-12-12",
      })
      yield* spend(asha, group.id, {
        amount: 700,
        paidBy: asha,
        between: everyone,
        currency: "EUR",
        spentOn: "2026-12-10",
      })
      assert.isNull((yield* dashboard(asha)).recap)
      yield* spend(asha, group.id, {
        amount: 1_000,
        paidBy: asha,
        between: everyone,
        spentOn: "2026-12-14",
      })

      const result = yield* recap(chen)
      assert.strictEqual(result.expenses, 3)
      assert.deepStrictEqual([result.firstDay, result.lastDay], ["2026-12-10", "2026-12-14"])
      assert.deepStrictEqual(
        result.totals.map(({ currency, amount }) => [currency, amount]),
        [
          ["INR", 10_000],
          ["EUR", 700],
        ],
      )
      assert.deepStrictEqual(
        result.biggest.map(({ description, amount }) => [description, amount]),
        [
          ["Villa", 9_000],
          ["Dinner", 700],
        ],
      )
      assert.deepStrictEqual(result.payers, [
        { userId: asha.me.id, times: 2 },
        { userId: ben.me.id, times: 1 },
      ])
      assert.deepStrictEqual(
        result.people.map(({ name }) => name),
        ["Asha", "Ben", "Chen"],
      )
      assert.deepStrictEqual((yield* dashboard(asha)).recap, result)
      assert.strictEqual((yield* Effect.flip(recap(diego)))._tag, "GroupNotFound")
    }),
  )

  it.effect("give awards for this month, or else for last month", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend, pay } = yield* world
      const add = (friend: Someone, paidBy: Someone, amount: number, spentOn: string) =>
        spend(asha, friend, { amount, paidBy, between: [asha, friend], spentOn })
      yield* add(ben, ben, 8_000, "2026-11-01")
      yield* add(chen, asha, 6_000, "2026-11-03")
      yield* add(chen, asha, 1_000, "2026-11-03")
      yield* pay(chen, asha, 3_500, { paidOn: "2026-11-05" })
      yield* pay(asha, ben, 4_000, { paidOn: "2026-11-09" })
      // Asha must not learn about this one.
      const group = yield* newGroup("Others", ben, diego)
      yield* asha.api.groups.removeMember({ params: { id: group.id, userId: asha.me.id } })
      yield* spend(ben, group.id, {
        amount: 99_000,
        paidBy: diego,
        between: [ben],
        spentOn: "2026-11-04",
      })

      const summary = (person: Someone, date: string) =>
        Effect.map(dashboard(person, date), ({ awards }) =>
          awards === null
            ? null
            : {
                month: awards.month,
                list: awards.list.map((award) =>
                  award.type === "biggestSpender"
                    ? `${award.person.name} spent ${award.amount}`
                    : `${award.person.name} settled in ${award.days}`,
                ),
              },
        )
      const november = { month: "2026-11", list: ["Ben spent 8000", "Chen settled in 2"] }
      assert.deepStrictEqual(yield* summary(asha, "2026-11-20"), november)
      assert.deepStrictEqual(yield* summary(asha, "2026-12-01"), november)
      assert.isNull(yield* summary(asha, "2027-01-01"))
    }),
  )

  it.effect("a payment that leaves something open wins nothing", () =>
    Effect.gen(function* () {
      const { asha, ben, spend, pay } = yield* world
      yield* spend(asha, ben, { amount: 1_000, paidBy: asha, between: [ben] })
      yield* pay(ben, asha, 999)
      assert.isNull((yield* dashboard(asha)).awards)
      yield* pay(ben, asha, 1)
      const { awards } = yield* dashboard(asha)
      assert.deepStrictEqual(
        awards?.list.map((award) => [award.type, award.person.name]),
        [["fastestToSettle", "Ben"]],
      )
    }),
  )

  it.effect("remember the categories you picked yourself, newest first", () =>
    Effect.gen(function* () {
      const { asha, ben, spend } = yield* world
      const base = { amount: 1_000, paidBy: asha, between: [ben] }
      const toit = { ...base, description: "Toit", categoryPicked: true } as const
      const first = yield* spend(asha, ben, { ...toit, category: "other" })
      yield* spend(asha, ben, { ...base, description: "Guessed" })
      yield* spend(ben, asha, { ...base, description: "By Ben", categoryPicked: true })
      yield* spend(asha, ben, { ...toit, description: "toit", category: "food" })
      const lamp = { ...toit, description: "Lamp", category: "shopping" } as const
      yield* spend(asha, ben, lamp)

      const picks = Effect.map(asha.api.expenses.categoryPicks(), (list) =>
        list.map(({ description, category }) => [description, category]),
      )
      assert.deepStrictEqual(yield* picks, [
        ["Lamp", "shopping"],
        ["toit", "food"],
      ])

      const changed = yield* asha.api.expenses.update({
        params: { id: first.id },
        payload: { ...expenseInput({ ...toit, category: "bills" }), version: first.version },
      })
      assert.deepStrictEqual([changed.category, changed.categoryPicked], ["bills", true])
      assert.deepStrictEqual(yield* picks, [
        ["Toit", "bills"],
        ["Lamp", "shopping"],
      ])
    }),
  )
})
