import { UserId } from "@settle/domain"
import { describe, expect, it } from "vitest"
import { impactOn } from "@/lib/expenses"
import { draftFromShares, emptySplit, resolveSplit, type SplitDraft, withMethod } from "@/lib/split"

const id = (n: number) => UserId.make(`00000000-0000-4000-8000-00000000000${n}`)
const [asha, ben, chen, diego] = [id(1), id(2), id(3), id(4)]
const people = [asha, ben, chen, diego]
const dinner = { id: "dinner", people, amount: 4_000_00, currency: "INR" } as const

const draft = (changes: Partial<SplitDraft>): SplitDraft => ({ ...emptySplit, ...changes })
const problemOf = (changes: Partial<SplitDraft>) => resolveSplit(draft(changes), dinner).problem
const total = (shares: ReadonlyArray<{ readonly amount: number }>) =>
  shares.reduce((sum, share) => sum + share.amount, 0)

describe("resolveSplit", () => {
  it("leaves people out", () => {
    const { split, shares } = resolveSplit(draft({ leftOut: [diego] }), dinner)
    expect(split).toEqual({ method: "equal", people: [asha, ben, chen] })
    expect(total(shares)).toBe(4_000_00)
  })

  it("needs somebody", () => {
    expect(problemOf({ leftOut: people })).toBe("Include at least one person.")
  })

  it("says how much is left or too much", () => {
    const percentages = (text: string) =>
      ({ method: "percentage", percentages: { [asha]: "40", [ben]: text } }) as const
    expect(problemOf(percentages("50"))).toBe("90% of 100%, 10% left")
    expect(problemOf(percentages("70"))).toBe("110% of 100%, 10% too much")
    expect(problemOf(percentages("60"))).toBeNull()
    expect(problemOf(percentages("59.99"))).toBe("99.99% of 100%, 0.01% left")

    const amounts = (text: string) =>
      ({ method: "custom", amounts: { [asha]: "3,000", [ben]: text } }) as const
    expect(problemOf(amounts("500"))).toBe("₹3,500.00 of ₹4,000.00, ₹500.00 left")
    expect(problemOf(amounts("1500"))).toBe("₹4,500.00 of ₹4,000.00, ₹500.00 too much")
    expect(problemOf(amounts("1000"))).toBeNull()
  })

  it("treats an empty or zero share as being left out", () => {
    const { split } = resolveSplit(
      draft({ method: "custom", amounts: { [asha]: "4000", [ben]: "0", [chen]: "" } }),
      dinner,
    )
    expect(split).toEqual({ method: "custom", shares: [{ userId: asha, amount: 4_000_00 }] })
  })

  it("ignores what was entered for someone who is now left out", () => {
    const changes = { method: "percentage", percentages: { [asha]: "100", [ben]: "50" } } as const
    expect(problemOf({ ...changes, leftOut: [ben] })).toBeNull()
  })

  it("refuses text that is not a number", () => {
    expect(problemOf({ method: "percentage", percentages: { [asha]: "ten" } })).toContain("Enter")
    expect(problemOf({ method: "custom", amounts: { [asha]: "ten" } })).toContain("not valid")
  })
})

describe("withMethod", () => {
  it("starts with an equal split that adds up, even when it is uneven", () => {
    const start = draft({ leftOut: [diego] })
    for (const method of ["percentage", "custom"] as const) {
      const { problem, shares } = resolveSplit(withMethod(start, method, dinner), dinner)
      expect(problem).toBeNull()
      expect(shares).toHaveLength(3)
      expect(total(shares)).toBe(4_000_00)
    }
  })

  it("keeps what was already entered", () => {
    const start = draft({ percentages: { [asha]: "100" } })
    expect(withMethod(start, "percentage", dinner).percentages).toEqual({ [asha]: "100" })
  })
})

it("opens a saved expense exactly as it was saved", () => {
  for (const method of ["equal", "percentage", "custom"] as const) {
    const saved = resolveSplit(withMethod(draft({ leftOut: [ben] }), method, dinner), dinner)
    const reopened = draftFromShares(
      { ...dinner, splitMethod: method, shares: saved.shares },
      people,
    )
    expect(reopened.leftOut).toEqual([ben])
    expect(resolveSplit(reopened, dinner)).toEqual(saved)
  }
})

it("says what an expense means for each person", () => {
  const { shares } = resolveSplit(draft({ leftOut: [chen, diego] }), dinner)
  const expense = { amount: 4_000_00, paidBy: asha, shares }
  expect(impactOn(asha, expense)).toEqual({ type: "lent", amount: 2_000_00 })
  expect(impactOn(ben, expense)).toEqual({ type: "borrowed", amount: 2_000_00 })
  expect(impactOn(chen, expense)).toEqual({ type: "notInvolved" })
  expect(impactOn(chen, { ...expense, paidBy: chen })).toEqual({ type: "lent", amount: 4_000_00 })
  const alone = resolveSplit(draft({ leftOut: [ben, chen, diego] }), dinner)
  expect(impactOn(asha, { ...expense, shares: alone.shares })).toEqual({ type: "ownCost" })
})
