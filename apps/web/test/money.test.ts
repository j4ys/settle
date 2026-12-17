import type { Currency } from "@settle/domain"
import { describe, expect, it } from "vitest"
import { formatDate, today } from "@/lib/dates"
import { formatAmountText, formatMoney, parseAmount, symbolOf, totalsOf } from "@/lib/money"

describe("formatMoney", () => {
  it.each<[number, Currency, string]>([
    [1_333_34, "INR", "₹1,333.34"],
    [1_24_000_00, "INR", "₹1,24,000.00"],
    [12_34_56_789_00, "INR", "₹12,34,56,789.00"],
    [-20_00, "EUR", "€20.00"],
    [500, "JPY", "¥500"],
    [1_234, "KWD", "KWD 1.234"],
    // These would all be "$" without a hint.
    [1_00, "AUD", "A$1.00"],
  ])("%i %s", (amount, currency, text) => {
    expect(formatMoney(amount, currency)).toBe(text)
  })
})

describe("parseAmount", () => {
  it.each<[string, Currency, number | null]>([
    ["4000", "INR", 4_000_00],
    ["4,000.00", "INR", 4_000_00],
    ["1,24,000", "INR", 1_24_000_00],
    [" 4 000.5 ", "INR", 4_000_50],
    [".5", "EUR", 50],
    ["12.", "EUR", 12_00],
    ["0", "EUR", 0],
    ["12,50", "EUR", 12_50],
    ["12,5", "EUR", 12_50],
    ["1,234", "EUR", 1_234_00],
    ["500", "JPY", 500],
    ["1,50", "JPY", 150],
    ["1.234", "KWD", 1_234],
    // Never guess when something is off.
    ["500.5", "JPY", null],
    ["1.234", "EUR", null],
    ["", "EUR", null],
    [".", "EUR", null],
    ["1.2.3", "EUR", null],
    ["-5", "EUR", null],
    ["12a", "EUR", null],
    ["1e5", "EUR", null],
    ["1000000000.01", "EUR", null],
    ["1000000000", "EUR", 100_000_000_000],
  ])("%j %s", (text, currency, amount) => {
    expect(parseAmount(text, currency)).toBe(amount)
  })

  it("reads back what the field shows", () => {
    for (const currency of ["INR", "EUR", "JPY", "KWD"] as const) {
      for (const amount of [1, 99, 100, 123_456, 99_999_999_999]) {
        expect(parseAmount(formatAmountText(amount, currency), currency)).toBe(amount)
      }
    }
  })
})

it("knows symbols", () => {
  expect(["INR", "EUR", "USD", "CHF"].map((currency) => symbolOf(currency as Currency))).toEqual([
    "₹",
    "€",
    "$",
    "CHF",
  ])
})

it("never mixes currencies or directions in totals", () => {
  const balances = (...list: ReadonlyArray<[Currency, number]>) => ({
    balances: list.map(([currency, amount]) => ({ currency, amount })),
  })
  expect(totalsOf([balances(["INR", -300]), balances(["INR", 100], ["EUR", -20])])).toEqual({
    owe: [
      { currency: "INR", amount: 300 },
      { currency: "EUR", amount: 20 },
    ],
    owed: [{ currency: "INR", amount: 100 }],
  })
})

it("uses the local date for today, not the UTC one", () => {
  expect(today(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05")
  expect(today(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05")
  expect(formatDate("2026-12-07")).toBe("7 Dec 2026")
})
