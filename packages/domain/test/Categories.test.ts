import { describe, expect, it } from "vitest"
import { CategoryPick, guessCategory } from "../src/index.ts"

const pick = (description: string, category: CategoryPick["category"]) =>
  new CategoryPick({ description, category })

describe("guessCategory", () => {
  it.each([
    ["Seafood dinner", "food"],
    ["Swiggy", "food"],
    ["Café", "food"],
    ["Blinkit order", "groceries"],
    ["Taxi", "travel"],
    ["Uber to the airport", "travel"],
    ["Scooter rental", "travel"],
    ["Rent for December", "rent"],
    ["ELECTRICITY!!", "bills"],
    ["Wi-fi and internet", "bills"],
    ["2 shirts", "shopping"],
    ["Movie tickets", "entertainment"],
    ["Dentist", "health"],
    ["Toit with the gang", "other"],
    ["2026", "other"],
    ["", "other"],
  ] as const)("guesses %s as %s", (description, category) => {
    expect(guessCategory(description)).toBe(category)
  })

  it("knows plurals", () => {
    expect(guessCategory("Pizzas")).toBe("food")
    expect(guessCategory("Sandwiches")).toBe("food")
    expect(guessCategory("Vegetables")).toBe("groceries")
  })

  it("looks at pairs of words first", () => {
    expect(guessCategory("Uber Eats")).toBe("food")
    expect(guessCategory("Swiggy Instamart")).toBe("groceries")
  })

  it("remembers what you picked, also as part of a longer description", () => {
    const picks = [pick("Toit", "food")]
    expect(guessCategory("toit", picks)).toBe("food")
    expect(guessCategory("Toit with the gang, 12 Dec", picks)).toBe("food")
    expect(guessCategory("Toiture", picks)).toBe("other")
  })

  it("prefers your pick to the word list", () => {
    expect(guessCategory("Office lunch", [pick("Office lunch", "bills")])).toBe("bills")
  })

  it("prefers the pick that says the most, and then the newest", () => {
    const picks = [pick("Ben", "health"), pick("Ben birthday", "shopping"), pick("Ben", "rent")]
    expect(guessCategory("Ben birthday surprise", picks)).toBe("shopping")
    expect(guessCategory("Ben", picks)).toBe("health")
  })

  it("learns nothing from a description without words", () => {
    expect(guessCategory("Dinner", [pick("123", "rent")])).toBe("food")
    expect(guessCategory("456", [pick("123", "rent")])).toBe("other")
  })

  it("works with other alphabets", () => {
    expect(guessCategory("किराना दुकान", [pick("किराना", "groceries")])).toBe("groceries")
  })
})
