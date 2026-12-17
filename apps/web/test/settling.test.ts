import { Balance, GroupId, GroupRef, Person, PersonDetail, UserId } from "@settle/domain"
import { describe, expect, it } from "vitest"
import { openCurrencies, openPlaces, previewPayment, scopeOf, sumOf } from "../src/lib/settling.ts"

const goa = GroupId.make("00000000-0000-4000-8000-00000000000a")
const flat = GroupId.make("00000000-0000-4000-8000-00000000000b")

const balance = (amount: number, currency: Balance["currency"] = "INR") =>
  new Balance({ currency, amount })

/** Asha and Ben from the design brief. */
const ben = new PersonDetail({
  person: new Person({
    id: UserId.make("00000000-0000-4000-8000-000000000001"),
    name: "Ben Okafor",
    image: null,
  }),
  balances: [balance(-314667)],
  hasExpenses: true,
  relationship: "friends",
  places: [
    { group: null, balances: [balance(-18000)] },
    { group: new GroupRef({ id: goa, name: "Goa trip" }), balances: [balance(-466667)] },
    {
      group: new GroupRef({ id: flat, name: "Flat 4B" }),
      balances: [balance(170000), balance(500, "EUR")],
    },
  ],
})

describe("previewPayment", () => {
  const places = openPlaces(ben, "INR")

  it("clears every place when the full balance is paid", () => {
    expect(sumOf(places)).toBe(-314667)
    expect(previewPayment(places, 314667)).toEqual([
      { name: "One-to-one", amount: 18000 },
      { name: "Goa trip", amount: 466667 },
      { name: "Flat 4B", amount: -170000 },
    ])
  })

  it("puts a smaller payment towards the largest debt", () => {
    expect(previewPayment(places, 200000)).toEqual([{ name: "Goa trip", amount: 200000 }])
  })

  it("refuses more than what is owed", () => {
    expect(previewPayment(places, 314668)).toBeNull()
  })

  it("works the same when they owe you", () => {
    expect(previewPayment(openPlaces(ben, "EUR"), 500)).toEqual([{ name: "Flat 4B", amount: 500 }])
    expect(previewPayment(openPlaces(ben, "EUR"), 501)).toBeNull()
  })
})

describe("openCurrencies", () => {
  it("includes a currency that is even overall but open in a place", () => {
    expect(openCurrencies(ben)).toEqual(["INR", "EUR"])
  })
})

describe("scopeOf", () => {
  it("covers everything, one-to-one or one group", () => {
    expect(scopeOf(null)).toEqual({ type: "everything" })
    expect(scopeOf("one-to-one")).toEqual({ type: "oneToOne" })
    expect(scopeOf(goa)).toEqual({ type: "group", groupId: goa })
  })
})
