import { assert, layer } from "@effect/vitest"
import type { HistoryEntryId } from "@settle/domain"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import { TestApp } from "./support/TestApp.ts"
import { describeEntry, newSettlementId, world } from "./support/world.ts"

/** Asha owes Ben 500 in Goa and 50 one-to-one. Ben owes Asha 200 in the flat. */
const severalPlaces = Effect.gen(function* () {
  const w = yield* world
  const { asha, ben, chen, newGroup, spend } = w
  const goa = yield* newGroup("Goa trip", ben, chen)
  const flat = yield* newGroup("Flat 4B", ben)
  yield* spend(asha, goa.id, { amount: 500, paidBy: ben, between: [asha] })
  yield* spend(asha, flat.id, { amount: 200, paidBy: asha, between: [ben] })
  yield* spend(asha, ben, { amount: 50, paidBy: ben, between: [asha] })
  return { ...w, goa, flat }
})

layer(TestApp.layer)("Settling up", (it) => {
  it.effect("in full clears every place, in both directions", () =>
    Effect.gen(function* () {
      const { asha, ben, pay, balance, balanceByPlace } = yield* severalPlaces
      const settlement = yield* pay(asha, ben, 350)
      assert.deepStrictEqual(
        settlement.parts.map(({ group, amount }) => [group?.name ?? null, amount]),
        [
          [null, 50],
          ["Flat 4B", -200],
          ["Goa trip", 500],
        ],
      )
      assert.deepStrictEqual(yield* balance(asha, ben), {})
      assert.deepStrictEqual(yield* balanceByPlace(ben, asha), {})
      const seenByBen = yield* ben.api.settlements.get({ params: { id: settlement.id } })
      assert.deepStrictEqual(seenByBen, settlement)
    }),
  )

  it.effect("in part goes to the largest debt first", () =>
    Effect.gen(function* () {
      const { asha, ben, pay, balance, balanceByPlace } = yield* severalPlaces
      yield* pay(asha, ben, 300)
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -50 })
      assert.deepStrictEqual(yield* balanceByPlace(asha, ben), {
        "one-to-one": { INR: -50 },
        "Flat 4B": { INR: 200 },
        "Goa trip": { INR: -200 },
      })
    }),
  )

  it.effect("can cover one place only", () =>
    Effect.gen(function* () {
      const { asha, ben, goa, flat, pay, balanceByPlace } = yield* severalPlaces
      yield* pay(asha, ben, 500, { scope: { type: "group", groupId: goa.id } })
      yield* pay(asha, ben, 50, { scope: { type: "oneToOne" } })
      assert.deepStrictEqual(yield* balanceByPlace(asha, ben), { "Flat 4B": { INR: 200 } })
      yield* pay(ben, asha, 200, { scope: { type: "group", groupId: flat.id } })
      assert.deepStrictEqual(yield* balanceByPlace(asha, ben), {})
    }),
  )

  it.effect("can be recorded by the person who received the money", () =>
    Effect.gen(function* () {
      const { asha, ben, pay, balance } = yield* severalPlaces
      const settlement = yield* pay(asha, ben, 350, { recordedBy: ben })
      assert.deepInclude(settlement, { createdBy: ben.me.id })
      assert.deepStrictEqual([settlement.from.name, settlement.to.name], ["Asha", "Ben"])
      assert.deepStrictEqual(yield* balance(ben, asha), {})
    }),
  )

  it.effect("never goes above what is owed, and says how much that is", () =>
    Effect.gen(function* () {
      const { asha, ben, goa, pay } = yield* severalPlaces
      const tooMuch = [
        [pay(asha, ben, 351), 350],
        [pay(asha, ben, 501, { scope: { type: "group", groupId: goa.id } }), 500],
        // Ben owes nothing overall, and nobody owes euros.
        [pay(ben, asha, 1), 0],
        [pay(asha, ben, 1, { currency: "EUR" }), 0],
      ] as const
      for (const [payment, owed] of tooMuch) {
        assert.deepInclude(yield* Effect.flip(payment), { _tag: "MoreThanOwed", owed })
      }
    }),
  )

  it.effect("works between group members who are not friends", () =>
    Effect.gen(function* () {
      const { ben, chen, goa, spend, pay, balance } = yield* severalPlaces
      yield* spend(ben, goa.id, { amount: 80, paidBy: ben, between: [chen] })
      yield* pay(chen, ben, 80)
      assert.deepStrictEqual(yield* balance(ben, chen), {})
      const oneToOne = pay(chen, ben, 1, { scope: { type: "oneToOne" } })
      assert.strictEqual((yield* Effect.flip(oneToOne))._tag, "PersonNotFound")
    }),
  )

  it.effect("is only between you and someone you share something with", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, flat, pay } = yield* severalPlaces
      const inFlat = { scope: { type: "group", groupId: flat.id } } as const
      for (const payment of [
        pay(ben, diego, 1),
        pay(asha, asha, 1),
        // Chen is Asha's friend, but not in this group.
        pay(asha, chen, 1, inFlat),
      ]) {
        assert.strictEqual((yield* Effect.flip(payment))._tag, "PersonNotFound")
      }
      const forOthers = asha.api.settlements.create({
        payload: {
          id: newSettlementId(),
          personId: ben.me.id,
          paidBy: chen.me.id,
          currency: "INR",
          amount: 1,
          scope: { type: "everything" },
          paidOn: "2026-12-15",
        },
      })
      assert.strictEqual((yield* Effect.flip(forOthers))._tag, "NotAParticipant")
    }),
  )

  it.effect("is saved once when a request is retried, even at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, pay, balance } = yield* severalPlaces
      const id = newSettlementId()
      const results = yield* Effect.all(
        Array.from({ length: 5 }, () => pay(asha, ben, 300, { id })),
        { concurrency: "unbounded" },
      )
      for (const result of results) assert.deepStrictEqual(result, results[0])
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -50 })
      const clash = pay(ben, asha, 1, { id })
      assert.strictEqual((yield* Effect.flip(clash))._tag, "MoreThanOwed")
    }),
  )

  it.effect("cannot pay the same debt twice when both record it at once", () =>
    Effect.gen(function* () {
      // Without a shared group, only the lock on the pair protects them.
      const { asha, ben, spend, pay, balance } = yield* world
      for (let attempt = 0; attempt < 25; attempt++) {
        yield* spend(asha, ben, { amount: 100, paidBy: ben, between: [asha] })
        const results = yield* Effect.all(
          [pay(asha, ben, 100), pay(asha, ben, 100, { recordedBy: ben })].map(Effect.result),
          { concurrency: "unbounded" },
        )
        assert.strictEqual(results.filter((result) => result._tag === "Success").length, 1)
        assert.deepStrictEqual(yield* balance(asha, ben), {})
      }
    }),
  )

  it.effect("in a group cannot overlap with an edit that lowers the debt", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, pay, balance } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      for (let attempt = 0; attempt < 25; attempt++) {
        const expense = yield* spend(asha, id, { amount: 100, paidBy: ben, between: [asha] })
        const [paid] = yield* Effect.all(
          [
            Effect.result(pay(asha, ben, 100)),
            asha.api.expenses.delete({ params: { id: expense.id } }),
          ],
          { concurrency: "unbounded" },
        )
        // Paid first, then deleted: Ben owes it back. Deleted first: nothing to pay.
        const expected = paid._tag === "Success" ? { INR: 100 } : {}
        assert.deepStrictEqual(yield* balance(asha, ben), expected)
        if (paid._tag === "Success") {
          yield* asha.api.settlements.undo({ params: { id: paid.success.id } })
        }
      }
    }),
  )

  it.effect("does not get stuck when many people settle across the same groups", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend, pay, balance } = yield* world
      const everyone = [asha, ben, chen, diego]
      const groups = [
        yield* newGroup("One", ben, chen, diego),
        yield* newGroup("Two", ben, chen, diego),
        yield* newGroup("Three", ben, chen, diego),
      ]
      for (const { id } of groups) {
        yield* spend(asha, id, { amount: 400, paidBy: asha, between: everyone })
        yield* spend(ben, id, { amount: 40, paidBy: ben, between: everyone })
      }
      yield* Effect.all(
        [pay(ben, asha, 270), pay(chen, asha, 300), pay(diego, asha, 300), pay(chen, ben, 30)],
        { concurrency: "unbounded" },
      )
      for (const person of [ben, chen, diego]) {
        assert.deepStrictEqual(yield* balance(asha, person), {})
      }
      assert.deepStrictEqual(yield* balance(ben, chen), {})
    }),
  )
})

layer(TestApp.layer)("Undoing a payment", (it) => {
  it.effect("brings the debt back, and either person can do it", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, pay, balanceByPlace } = yield* severalPlaces
      const before = yield* balanceByPlace(asha, ben)
      const { id } = yield* pay(asha, ben, 350)
      const params = { id }
      for (const attempt of [
        chen.api.settlements.undo({ params }),
        chen.api.settlements.get({ params }),
      ]) {
        assert.strictEqual((yield* Effect.flip(attempt))._tag, "SettlementNotFound")
      }
      yield* ben.api.settlements.undo({ params })
      assert.deepStrictEqual(yield* balanceByPlace(asha, ben), before)
      const again = asha.api.settlements.undo({ params })
      assert.strictEqual((yield* Effect.flip(again))._tag, "SettlementNotFound")
      // A late retry of the original request must not bring it back.
      assert.strictEqual((yield* Effect.flip(pay(asha, ben, 350, { id })))._tag, "IdTaken")
    }),
  )

  it.effect("is refused once it would leave a debt someone cannot see", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, pay } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      yield* spend(asha, id, { amount: 100, paidBy: ben, between: [asha] })
      const inGroup = yield* pay(asha, ben, 100)
      yield* ben.api.groups.removeMember({ params: { id, userId: ben.me.id } })
      const undoInGroup = asha.api.settlements.undo({ params: { id: inGroup.id } })
      assert.deepInclude(yield* Effect.flip(undoInGroup), {
        _tag: "MemberLeft",
        userId: ben.me.id,
      })

      yield* spend(asha, ben, { amount: 100, paidBy: ben, between: [asha] })
      const oneToOne = yield* pay(asha, ben, 100)
      yield* asha.api.friends.remove({ params: { userId: ben.me.id } })
      const undoOneToOne = ben.api.settlements.undo({ params: { id: oneToOne.id } })
      assert.strictEqual((yield* Effect.flip(undoOneToOne))._tag, "NotFriends")
    }),
  )

  it.effect("cannot slip past someone leaving the group at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, pay } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      yield* spend(asha, id, { amount: 100, paidBy: ben, between: [asha] })
      for (let attempt = 0; attempt < 25; attempt++) {
        const payment = yield* pay(asha, ben, 100)
        const [undone, left] = yield* Effect.all(
          [
            Effect.result(asha.api.settlements.undo({ params: { id: payment.id } })),
            Effect.result(ben.api.groups.removeMember({ params: { id, userId: ben.me.id } })),
          ],
          { concurrency: "unbounded" },
        )
        assert.notStrictEqual(undone._tag, left._tag)
        if (left._tag === "Success") {
          yield* asha.api.groups.addMembers({ params: { id }, payload: { members: [ben.me.id] } })
          yield* asha.api.settlements.undo({ params: { id: payment.id } })
        }
      }
    }),
  )
})

layer(TestApp.layer)("History with a person", (it) => {
  it.effect("has one-to-one expenses and whole payments, in pages without gaps", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, pay } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      yield* spend(asha, id, { amount: 500, paidBy: ben, between: [asha] })
      const expected: Array<string> = []
      // Alternate, all on one day, so the order depends on when they were added.
      for (let n = 1; n <= 35; n++) {
        const description = `Expense ${n}`
        yield* spend(asha, ben, {
          amount: n,
          paidBy: ben,
          between: [asha],
          description,
          spentOn: "2026-12-15",
        })
        yield* pay(asha, ben, n)
        expected.unshift(`Asha -> Ben ${n}`, description)
      }
      // An odd one at the top, so pages end on payments as well as expenses.
      const description = "Latest"
      yield* spend(asha, ben, {
        amount: 1,
        paidBy: ben,
        between: [asha],
        description,
        spentOn: "2026-12-16",
      })
      expected.unshift(description)

      const seen: Array<string> = []
      let before: HistoryEntryId | undefined
      let hasMore = true
      while (hasMore) {
        const page = yield* ben.api.people.history({
          params: { userId: asha.me.id },
          query: before === undefined ? {} : { before },
        })
        seen.push(...page.entries.map(describeEntry))
        const last = page.entries.at(-1)
        before = last?.type === "expense" ? last.expense.id : last?.payment.id
        hasMore = page.hasMore
      }
      assert.deepStrictEqual(seen, expected)
    }),
  )

  it.effect("is not for strangers", () =>
    Effect.gen(function* () {
      const { ben, chen } = yield* world
      const history = ben.api.people.history({ params: { userId: chen.me.id }, query: {} })
      assert.strictEqual((yield* Effect.flip(history))._tag, "PersonNotFound")
    }),
  )
})

layer(TestApp.layer)("The database and payments", (it) => {
  it.effect("refuses parts that do not add up, whatever the code does", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const { asha, ben, pay, balance } = yield* severalPlaces
      const { id } = yield* pay(asha, ben, 350)
      for (const statement of [
        sql`UPDATE settlements SET amount = amount + 1 WHERE id = ${id}`,
        sql`UPDATE settlement_allocations SET amount = amount + 1 WHERE settlement_id = ${id}`,
        sql`DELETE FROM settlement_allocations WHERE settlement_id = ${id}`,
      ]) {
        assert.strictEqual((yield* Effect.flip(statement))._tag, "SqlError")
      }
      assert.deepStrictEqual(yield* balance(asha, ben), {})
    }),
  )
})
