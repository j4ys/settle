import { randomUUID } from "node:crypto"
import {
  type Category,
  type Currency,
  ExpenseId,
  type ExpensePlace,
  GroupId,
  type HistoryEntry,
  SettlementId,
  type SettlementScope,
  Split,
  type UserId,
} from "@settle/domain"
import { Effect, Schema } from "effect"
import { TestApp } from "./TestApp.ts"

const decodeSplit = Schema.decodeUnknownSync(Split)

export const newExpenseId = () => ExpenseId.make(randomUUID())
export const newGroupId = () => GroupId.make(randomUUID())
export const newSettlementId = () => SettlementId.make(randomUUID())

/** `{ INR: -18000 }` is easier to compare than a list of balances. */
export const asRecord = (
  balances: ReadonlyArray<{ readonly currency: Currency; readonly amount: number }>,
) => Object.fromEntries(balances.map(({ currency, amount }) => [currency, amount]))

/** One short line per entry, such as `Dinner` or `Ben -> Asha 18000`. */
export const describeEntry = (entry: HistoryEntry) =>
  entry.type === "expense"
    ? entry.expense.description
    : `${entry.payment.from.name} -> ${entry.payment.to.name} ${entry.payment.amount}`

/**
 * Asha, Ben, Chen and Diego. Asha is friends with everyone, and nobody else is
 * friends with each other.
 */
export const world = Effect.gen(function* () {
  const app = yield* TestApp
  const [asha, ben, chen, diego] = yield* Effect.all([
    app.signUp("Asha"),
    app.signUp("Ben"),
    app.signUp("Chen"),
    app.signUp("Diego"),
  ])
  type Someone = typeof asha

  const befriend = (one: Someone, other: Someone) =>
    Effect.gen(function* () {
      yield* one.api.friends.sendRequest({ payload: { friendCode: other.me.friendCode } })
      yield* other.api.friends.sendRequest({ payload: { friendCode: one.me.friendCode } })
    })
  for (const friend of [ben, chen, diego]) yield* befriend(asha, friend)

  /** Asha creates a group. She is always in it. */
  const newGroup = (name: string, ...members: ReadonlyArray<Someone>) =>
    asha.api.groups.create({
      payload: { id: newGroupId(), name, members: members.map((member) => member.me.id) },
    })

  /** `by` adds an expense, split equally. */
  const spend = (
    by: Someone,
    place: GroupId | Someone,
    expense: {
      readonly amount: number
      readonly paidBy: Someone
      readonly between: ReadonlyArray<Someone>
      readonly description?: string
      readonly currency?: Currency
      readonly spentOn?: string
      readonly category?: Category
      readonly categoryPicked?: boolean
      readonly id?: ExpenseId
    },
  ) => {
    const where: ExpensePlace =
      typeof place === "string"
        ? { type: "group", groupId: place }
        : { type: "friend", friendId: place.me.id }
    return by.api.expenses.create({
      payload: {
        id: expense.id ?? newExpenseId(),
        place: where,
        ...expenseInput(expense),
      },
    })
  }

  /** `from` records that they paid `to`. */
  const pay = (
    from: Someone,
    to: Someone,
    amount: number,
    options: {
      readonly scope?: SettlementScope
      readonly currency?: Currency
      readonly id?: SettlementId
      readonly paidOn?: string
      readonly recordedBy?: Someone
    } = {},
  ) => {
    const by = options.recordedBy ?? from
    return by.api.settlements.create({
      payload: {
        id: options.id ?? newSettlementId(),
        personId: by === from ? to.me.id : from.me.id,
        paidBy: from.me.id,
        currency: options.currency ?? "INR",
        amount,
        scope: options.scope ?? { type: "everything" },
        paidOn: options.paidOn ?? "2026-12-15",
      },
    })
  }

  /** What `other` owes `person` overall. */
  const balance = (person: Someone, other: Someone) =>
    Effect.map(person.api.people.get({ params: { userId: other.me.id } }), ({ balances }) =>
      asRecord(balances),
    )

  /** What `other` owes `person` in each place, leaving out settled ones. */
  const balanceByPlace = (person: Someone, other: Someone) =>
    Effect.map(person.api.people.get({ params: { userId: other.me.id } }), ({ places }) =>
      Object.fromEntries(
        places
          .filter((place) => place.balances.length > 0)
          .map((place) => [place.group?.name ?? "one-to-one", asRecord(place.balances)]),
      ),
    )

  return { asha, ben, chen, diego, befriend, newGroup, spend, pay, balance, balanceByPlace }
})

/** The fields of an equal split, for adding or editing an expense. */
export const expenseInput = (expense: {
  readonly amount: number
  readonly paidBy: { readonly me: { readonly id: UserId } }
  readonly between: ReadonlyArray<{ readonly me: { readonly id: UserId } }>
  readonly description?: string
  readonly currency?: Currency
  readonly spentOn?: string
  readonly category?: Category
  readonly categoryPicked?: boolean
}) => ({
  description: expense.description ?? "Dinner",
  amount: expense.amount,
  currency: expense.currency ?? ("INR" as const),
  paidBy: expense.paidBy.me.id,
  spentOn: expense.spentOn ?? "2026-12-10",
  category: expense.category ?? ("food" as const),
  categoryPicked: expense.categoryPicked ?? false,
  split: decodeSplit({
    method: "equal",
    people: expense.between.map((person) => person.me.id),
  }),
})
