import { Expense, ExpenseId, type ExpenseInput, splitExpense, UserId } from "@settle/domain"
import { Result } from "effect"
import { describe, expect, it } from "vitest"
import { impactOn, isSaved } from "../src/lib/expenses.ts"

const me = UserId.make("00000000-0000-4000-8000-000000000001")
const ben = UserId.make("00000000-0000-4000-8000-000000000002")
const id = ExpenseId.make("00000000-0000-4000-8000-0000000000e1")

const input: ExpenseInput = {
  description: "Taxi",
  amount: 1001,
  currency: "INR",
  paidBy: me,
  spentOn: "2026-12-05",
  category: "travel",
  categoryPicked: false,
  split: { method: "equal", people: [me, ben] },
}
const saved = new Expense({
  id,
  description: input.description,
  amount: input.amount,
  currency: input.currency,
  paidBy: input.paidBy,
  spentOn: input.spentOn,
  category: input.category,
  categoryPicked: input.categoryPicked,
  group: null,
  splitMethod: "equal",
  shares: Result.getOrThrow(splitExpense({ id, amount: input.amount, split: input.split })),
  people: [],
  leftGroup: [],
  createdBy: me,
  version: 1,
})

describe("impactOn", () => {
  const expense = (paidBy: UserId, shares: Record<string, number>) => ({
    amount: 1000,
    paidBy,
    shares: Object.entries(shares).map(([userId, amount]) => ({
      userId: UserId.make(userId),
      amount,
      basisPoints: null,
    })),
  })

  it("tells what you lent or borrowed", () => {
    expect(impactOn(me, expense(me, { [me]: 400, [ben]: 600 }))).toEqual({
      type: "lent",
      amount: 600,
    })
    expect(impactOn(me, expense(ben, { [me]: 400, [ben]: 600 }))).toEqual({
      type: "borrowed",
      amount: 400,
    })
  })

  it("tells when nothing changes for you", () => {
    expect(impactOn(me, expense(me, { [me]: 1000 }))).toEqual({ type: "ownCost" })
    expect(impactOn(me, expense(ben, { [ben]: 1000 }))).toEqual({ type: "notInvolved" })
  })
})

describe("isSaved", () => {
  it("recognises the same expense", () => {
    expect(isSaved(saved, input)).toBe(true)
    const otherOrder: ExpenseInput = { ...input, split: { method: "equal", people: [ben, me] } }
    expect(isSaved(saved, otherOrder)).toBe(true)
  })

  it.each<[string, Partial<ExpenseInput>]>([
    ["description", { description: "Bus" }],
    ["amount", { amount: 1003 }],
    ["currency", { currency: "EUR" }],
    ["payer", { paidBy: ben }],
    ["date", { spentOn: "2026-12-06" }],
    ["category", { category: "food" }],
    ["way the category was chosen", { categoryPicked: true }],
    ["people", { split: { method: "equal", people: [me] } }],
    [
      "method",
      {
        split: {
          method: "custom",
          shares: [
            { userId: me, amount: 501 },
            { userId: ben, amount: 500 },
          ],
        },
      },
    ],
  ])("notices a different %s", (_, change) => {
    expect(isSaved(saved, { ...input, ...change })).toBe(false)
  })
})
