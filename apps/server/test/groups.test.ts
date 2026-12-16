import { assert, layer } from "@effect/vitest"
import type { GroupDetail } from "@settle/domain"
import { Effect } from "effect"
import { TestApp } from "./support/TestApp.ts"
import { asRecord, describeEntry, expenseInput, newGroupId, world } from "./support/world.ts"

const names = (group: GroupDetail) => group.members.map(({ person }) => person.name)

layer(TestApp.layer)("Groups", (it) => {
  it.effect("are the same for every member, friends or not", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, newGroup } = yield* world
      const group = yield* newGroup("Goa trip", ben, chen)
      assert.deepStrictEqual(names(group), ["Asha", "Ben", "Chen"])

      const seenByBen = yield* ben.api.groups.get({ params: { id: group.id } })
      assert.deepStrictEqual(
        seenByBen.members.map(({ person, relationship }) => [person.name, relationship]),
        [
          ["Asha", "friends"],
          ["Ben", "self"],
          ["Chen", "none"],
        ],
      )
      const [summary] = yield* chen.api.groups.list()
      assert.deepInclude(summary, { id: group.id, name: "Goa trip", balances: [] })
      assert.strictEqual(summary?.hasExpenses, false)
      assert.strictEqual((yield* asha.api.groups.list()).length, 1)
    }),
  )

  it.effect("can have only you in them", () =>
    Effect.gen(function* () {
      const { asha, newGroup } = yield* world
      // Naming yourself as a member changes nothing.
      assert.deepStrictEqual(names(yield* newGroup("Book club")), ["Asha"])
      assert.deepStrictEqual(names(yield* newGroup("Book club", asha)), ["Asha"])
    }),
  )

  it.effect("are created once when a request is retried", () =>
    Effect.gen(function* () {
      const { asha, ben, chen } = yield* world
      const payload = { id: newGroupId(), name: "Flat 4B", members: [ben.me.id] }
      const results = yield* Effect.all(
        Array.from({ length: 5 }, () => asha.api.groups.create({ payload })),
        { concurrency: "unbounded" },
      )
      for (const result of results) assert.deepStrictEqual(result, results[0])
      assert.strictEqual((yield* ben.api.groups.list()).length, 1)
      const clash = chen.api.groups.create({ payload: { ...payload, members: [] } })
      assert.strictEqual((yield* Effect.flip(clash))._tag, "IdTaken")
    }),
  )

  it.effect("only take friends of the person adding them", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      // Ben is a member, but Chen is not Ben's friend.
      const byBen = ben.api.groups.addMembers({
        params: { id },
        payload: { members: [chen.me.id] },
      })
      assert.strictEqual((yield* Effect.flip(byBen))._tag, "NotFriends")
      const created = ben.api.groups.create({
        payload: { id: newGroupId(), name: "Secret", members: [asha.me.id, chen.me.id] },
      })
      assert.strictEqual((yield* Effect.flip(created))._tag, "NotFriends")
      assert.strictEqual((yield* chen.api.groups.list()).length, 0)

      // Someone who is already in the group is skipped, friend or not.
      const added = yield* asha.api.groups.addMembers({
        params: { id },
        payload: { members: [ben.me.id, diego.me.id] },
      })
      assert.deepStrictEqual(names(added), ["Asha", "Ben", "Diego"])
    }),
  )

  it.effect("do not exist for anyone else", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      const expense = yield* spend(asha, id, { amount: 100, paidBy: asha, between: [asha, ben] })
      const params = { id }
      const errors = [
        yield* Effect.flip(chen.api.groups.get({ params })),
        yield* Effect.flip(chen.api.groups.history({ params, query: {} })),
        yield* Effect.flip(
          chen.api.groups.addMembers({ params, payload: { members: [asha.me.id] } }),
        ),
        yield* Effect.flip(chen.api.groups.removeMember({ params: { id, userId: ben.me.id } })),
        yield* Effect.flip(spend(chen, id, { amount: 100, paidBy: chen, between: [chen] })),
      ]
      for (const error of errors) assert.strictEqual(error._tag, "GroupNotFound")
      const read = diego.api.expenses.get({ params: { id: expense.id } })
      assert.strictEqual((yield* Effect.flip(read))._tag, "ExpenseNotFound")
    }),
  )

  it.effect("let members become friends without a code", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen)
      const ask = (userId: typeof ben.me.id) => ben.api.friends.sendRequest({ payload: { userId } })
      assert.strictEqual((yield* ask(chen.me.id)).outcome, "requested")
      const { members } = yield* ben.api.groups.get({ params: { id } })
      assert.strictEqual(
        members.find(({ person }) => person.id === chen.me.id)?.relationship,
        "requestSent",
      )
      // Knowing an id is not enough outside your groups.
      assert.strictEqual((yield* Effect.flip(ask(diego.me.id)))._tag, "PersonNotFound")
      assert.strictEqual((yield* Effect.flip(ask(ben.me.id)))._tag, "CannotAddYourself")
      assert.strictEqual((yield* Effect.flip(ask(asha.me.id)))._tag, "AlreadyFriends")
    }),
  )
})

layer(TestApp.layer)("Group expenses", (it) => {
  it.effect("can leave someone out", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen, diego)
      const expense = yield* spend(asha, id, {
        amount: 300_00,
        paidBy: asha,
        between: [asha, ben, chen],
      })
      assert.strictEqual(expense.group?.name, "Goa trip")
      assert.deepStrictEqual(
        expense.shares.map((share) => share.amount),
        [100_00, 100_00, 100_00],
      )
      assert.deepStrictEqual(
        expense.people.map((person) => person.name),
        ["Asha", "Ben", "Chen", "Diego"],
      )
      const balancesOf = (person: typeof asha) =>
        Effect.map(person.api.groups.get({ params: { id } }), (group) => asRecord(group.balances))
      assert.deepStrictEqual(yield* balancesOf(asha), { INR: 200_00 })
      assert.deepStrictEqual(yield* balancesOf(ben), { INR: -100_00 })
      assert.deepStrictEqual(yield* balancesOf(diego), {})
    }),
  )

  it.effect("show who owes whom, for every pair", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen, diego)
      const everyone = [asha, ben, chen, diego]
      yield* spend(asha, id, { amount: 400_00, paidBy: ben, between: everyone })
      yield* spend(ben, id, { amount: 90_00, paidBy: asha, between: [asha, ben, chen] })
      yield* spend(chen, id, { amount: 10_00, paidBy: chen, between: [diego], currency: "EUR" })

      const group = yield* diego.api.groups.get({ params: { id } })
      const nameOf = new Map(everyone.map((person) => [person.me.id, person.me.name]))
      assert.sameDeepMembers(
        group.debts.map(({ debtor, creditor, currency, amount }) => [
          nameOf.get(debtor),
          nameOf.get(creditor),
          currency,
          amount,
        ]),
        [
          ["Asha", "Ben", "INR", 70_00],
          ["Chen", "Ben", "INR", 100_00],
          ["Diego", "Ben", "INR", 100_00],
          ["Chen", "Asha", "INR", 30_00],
          ["Diego", "Chen", "EUR", 10_00],
        ],
      )
      assert.deepStrictEqual(asRecord(group.totals), { EUR: 10_00, INR: 490_00 })
      assert.deepStrictEqual(asRecord(group.balances), { EUR: -10_00, INR: -100_00 })
    }),
  )

  it.effect("count towards the balance between two people, place by place", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend, balance, balanceByPlace } = yield* world
      const goa = yield* newGroup("Goa trip", ben)
      const flat = yield* newGroup("Flat 4B", ben)
      yield* spend(asha, goa.id, { amount: 500_00, paidBy: ben, between: [asha] })
      yield* spend(asha, flat.id, { amount: 200_00, paidBy: asha, between: [ben] })
      yield* spend(asha, ben, { amount: 50_00, paidBy: ben, between: [asha] })
      assert.deepStrictEqual(yield* balance(asha, ben), { INR: -350_00 })
      assert.deepStrictEqual(yield* balance(ben, asha), { INR: 350_00 })
      assert.deepStrictEqual(yield* balanceByPlace(asha, ben), {
        "one-to-one": { INR: -50_00 },
        "Flat 4B": { INR: 200_00 },
        "Goa trip": { INR: -500_00 },
      })
      const { friends } = yield* asha.api.friends.overview()
      const row = friends.find(({ person }) => person.id === ben.me.id)
      assert.deepStrictEqual(asRecord(row?.balances ?? []), { INR: -350_00 })
      assert.strictEqual(row?.hasExpenses, true)
    }),
  )

  it.effect("are only about members, and only their author can change them", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, diego, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen)
      const outsider = spend(asha, id, { amount: 100, paidBy: asha, between: [asha, diego] })
      assert.strictEqual((yield* Effect.flip(outsider))._tag, "NotAParticipant")

      const input = { amount: 100_00, paidBy: ben, between: [asha, ben] }
      const expense = yield* spend(asha, id, input)
      const params = { id: expense.id }
      const payload = { version: 1, ...expenseInput({ ...input, between: [chen] }) }
      assert.strictEqual(
        (yield* Effect.flip(ben.api.expenses.update({ params, payload })))._tag,
        "NotExpenseCreator",
      )
      const updated = yield* asha.api.expenses.update({ params, payload })
      assert.deepStrictEqual(
        updated.shares.map((share) => share.userId),
        [chen.me.id],
      )
      yield* asha.api.expenses.delete({ params })
      const { hasExpenses, debts } = yield* ben.api.groups.get({ params: { id } })
      assert.deepStrictEqual({ hasExpenses, debts }, { hasExpenses: false, debts: [] })
    }),
  )

  it.effect("between people who are not friends show up on the person's page", () =>
    Effect.gen(function* () {
      const { ben, chen, diego, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen)
      yield* spend(ben, id, { amount: 80_00, paidBy: ben, between: [chen] })
      const page = yield* ben.api.people.get({ params: { userId: chen.me.id } })
      assert.deepInclude(page, { relationship: "none", hasExpenses: true })
      assert.deepStrictEqual(
        page.places.map(({ group, balances }) => [group?.name, asRecord(balances)]),
        [["Goa trip", { INR: 80_00 }]],
      )
      const stranger = ben.api.people.get({ params: { userId: diego.me.id } })
      assert.strictEqual((yield* Effect.flip(stranger))._tag, "PersonNotFound")
    }),
  )
})

layer(TestApp.layer)("Leaving a group", (it) => {
  it.effect("is possible only when settled up with every member", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen)
      const leave = ben.api.groups.removeMember({ params: { id, userId: ben.me.id } })
      // Ben owes Asha what Chen owes Ben: zero overall, but not settled.
      yield* spend(asha, id, { amount: 100, paidBy: asha, between: [ben] })
      const other = yield* spend(ben, id, { amount: 100, paidBy: ben, between: [chen] })
      const { balances } = yield* ben.api.groups.get({ params: { id } })
      assert.deepStrictEqual(balances, [])
      assert.strictEqual((yield* Effect.flip(leave))._tag, "NotSettledUp")

      yield* ben.api.expenses.delete({ params: { id: other.id } })
      yield* spend(ben, id, { amount: 100, paidBy: ben, between: [asha] })
      yield* leave
      assert.strictEqual((yield* ben.api.groups.list()).length, 0)
      const again = asha.api.groups.removeMember({ params: { id, userId: ben.me.id } })
      assert.strictEqual((yield* Effect.flip(again))._tag, "PersonNotFound")
    }),
  )

  it.effect("keeps old expenses, but nobody can change those about the person who left", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben, chen)
      const old = yield* spend(asha, id, { amount: 100, paidBy: asha, between: [ben] })
      yield* spend(asha, id, { amount: 100, paidBy: ben, between: [asha] })
      const without = yield* spend(asha, id, { amount: 100, paidBy: asha, between: [chen] })
      yield* asha.api.groups.removeMember({ params: { id, userId: ben.me.id } })

      const seen = yield* asha.api.expenses.get({ params: { id: old.id } })
      assert.deepStrictEqual(seen.leftGroup, [ben.me.id])
      assert.include(
        seen.people.map((person) => person.name),
        "Ben",
      )
      const input = expenseInput({ amount: 900, paidBy: asha, between: [chen] })
      const change = asha.api.expenses.update({
        params: { id: old.id },
        payload: { version: 1, ...input },
      })
      assert.deepInclude(yield* Effect.flip(change), { _tag: "MemberLeft", userId: ben.me.id })
      const remove = asha.api.expenses.delete({ params: { id: old.id } })
      assert.strictEqual((yield* Effect.flip(remove))._tag, "MemberLeft")
      // Ben cannot see it any more, and cannot be put into another expense.
      const read = ben.api.expenses.get({ params: { id: old.id } })
      assert.strictEqual((yield* Effect.flip(read))._tag, "ExpenseNotFound")
      const addBen = asha.api.expenses.update({
        params: { id: without.id },
        payload: {
          version: 1,
          ...expenseInput({ amount: 100, paidBy: asha, between: [ben, chen] }),
        },
      })
      assert.strictEqual((yield* Effect.flip(addBen))._tag, "NotAParticipant")

      // Coming back lifts the restriction.
      yield* asha.api.groups.addMembers({ params: { id }, payload: { members: [ben.me.id] } })
      yield* change
    }),
  )

  it.effect("cannot slip past an expense being added or edited at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, newGroup, spend } = yield* world
      const { id } = yield* newGroup("Goa trip", ben)
      const nothingOwed = { amount: 100, paidBy: asha, between: [asha] }
      const benOwes = { amount: 100, paidBy: asha, between: [ben] }
      for (let attempt = 0; attempt < 40; attempt++) {
        const draft = yield* spend(asha, id, nothingOwed)
        const update = asha.api.expenses.update({
          params: { id: draft.id },
          payload: { version: 1, ...expenseInput(benOwes) },
        })
        const save = Effect.gen(function* () {
          return attempt % 2 === 0 ? yield* spend(asha, id, benOwes) : yield* update
        })
        const [saved, left] = yield* Effect.all(
          [
            Effect.result(save),
            Effect.result(ben.api.groups.removeMember({ params: { id, userId: ben.me.id } })),
          ],
          { concurrency: "unbounded" },
        )
        // Exactly one wins. Both would leave a debt with someone who is gone.
        assert.notStrictEqual(saved._tag, left._tag)
        if (saved._tag === "Success") {
          yield* asha.api.expenses.delete({ params: { id: saved.success.id } })
        } else {
          yield* asha.api.groups.addMembers({ params: { id }, payload: { members: [ben.me.id] } })
        }
      }
    }),
  )
})

layer(TestApp.layer)("Group history", (it) => {
  it.effect("mixes expenses and payments, showing only this group's part", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, newGroup, spend, pay } = yield* world
      const goa = yield* newGroup("Goa trip", ben, chen)
      const flat = yield* newGroup("Flat 4B", ben)
      yield* spend(asha, goa.id, {
        amount: 500,
        paidBy: ben,
        between: [asha],
        description: "Hotel",
        spentOn: "2026-12-01",
      })
      yield* spend(asha, flat.id, {
        amount: 200,
        paidBy: asha,
        between: [ben],
        description: "Rent",
        spentOn: "2026-12-02",
      })
      yield* pay(asha, ben, 300, { paidOn: "2026-12-03" })
      yield* spend(chen, goa.id, {
        amount: 900,
        paidBy: chen,
        between: [chen],
        description: "Boat",
        spentOn: "2026-12-04",
      })
      const historyOf = (id: typeof goa.id, person: typeof asha) =>
        Effect.map(
          person.api.groups.history({ params: { id }, query: {} }),
          ({ entries }) => entries,
        )

      // Chen is not part of the payment, but it belongs to the group's history.
      const inGoa = yield* historyOf(goa.id, chen)
      assert.deepStrictEqual(inGoa.map(describeEntry), ["Boat", "Asha -> Ben 500", "Hotel"])
      const payment = inGoa[1]
      assert.strictEqual(payment?.type === "payment" && payment.payment.coversSeveralPlaces, true)
      // In the flat it was Ben who owed, so there the payment goes the other way.
      const inFlat = yield* historyOf(flat.id, ben)
      assert.deepStrictEqual(inFlat.map(describeEntry), ["Ben -> Asha 200", "Rent"])
    }),
  )
})
