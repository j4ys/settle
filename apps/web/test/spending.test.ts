import { GroupId, GroupRef, Spending } from "@settle/domain"
import { describe, expect, it } from "vitest"
import { monthsUntil } from "@/lib/dates"
import { byCurrency, isOld, moodOf } from "@/lib/home"
import { byCategory, byPlace, currenciesOf, sumOf } from "@/lib/spending"

const goa = new GroupRef({
  id: GroupId.make("00000000-0000-4000-8000-000000000001"),
  name: "Goa trip",
})
const row = (changes: Partial<ConstructorParameters<typeof Spending>[0]>) =>
  new Spending({
    month: "2026-12",
    currency: "INR",
    category: "food",
    group: null,
    amount: 100,
    expenses: 1,
    ...changes,
  })

describe("monthsUntil", () => {
  it("goes back over the new year", () => {
    expect(monthsUntil("2026-02-28", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"])
    expect(monthsUntil("2026-12-31", 1)).toEqual(["2026-12"])
  })
})

describe("spending", () => {
  const rows = [
    row({ amount: 100 }),
    row({ amount: 500, category: "travel", group: goa }),
    row({ amount: 450, group: goa }),
  ]

  it("adds up by category, largest first", () => {
    expect(byCategory(rows, (category) => category.toUpperCase())).toEqual([
      { key: "food", name: "FOOD", amount: 550 },
      { key: "travel", name: "TRAVEL", amount: 500 },
    ])
  })

  it("adds up by group, with everything one-to-one together", () => {
    expect(byPlace(rows)).toEqual([
      { key: goa.id, name: "Goa trip", amount: 950 },
      { key: "oneToOne", name: "One-to-one", amount: 100 },
    ])
    expect(sumOf(rows)).toBe(1050)
  })

  it("starts with the currency used most often", () => {
    expect(
      currenciesOf([
        row({ currency: "JPY", amount: 9_000 }),
        row({ expenses: 2 }),
        row({ currency: "EUR", expenses: 3 }),
      ]),
    ).toEqual(["EUR", "INR", "JPY"])
    expect(currenciesOf([])).toEqual([])
  })
})

describe("moodOf", () => {
  it.each([
    ["asleep", []],
    ["happy", [{ currency: "INR", amount: 100 }]],
    ["worried", [{ currency: "INR", amount: -100 }]],
    [
      "happy",
      [
        { currency: "INR", amount: -100 },
        { currency: "INR", amount: 100 },
      ],
    ],
    [
      "worried",
      [
        { currency: "INR", amount: 900 },
        { currency: "EUR", amount: -1 },
      ],
    ],
  ] as const)("is %s for %j", (mood, balances) => {
    expect(moodOf(balances)).toBe(mood)
  })
})

describe("balances", () => {
  it("are old after a month", () => {
    expect(isOld({ since: "2026-11-16" }, "2026-12-17")).toBe(false)
    expect(isOld({ since: "2026-11-15" }, "2026-12-17")).toBe(true)
  })

  it("are never compared between currencies", () => {
    const balances = [
      { currency: "JPY", amount: 9_000 },
      { currency: "INR", amount: 100 },
      { currency: "INR", amount: -500 },
    ] as const
    expect(byCurrency(balances).map(({ amount }) => amount)).toEqual([-500, 100, 9_000])
  })
})
