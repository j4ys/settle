import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"
import { CalendarDate } from "../src/index.ts"

describe("CalendarDate", () => {
  it("accepts only dates that exist", () => {
    const isDate = Schema.is(CalendarDate)
    for (const date of ["2026-12-17", "2028-02-29"]) assert.isTrue(isDate(date), date)
    for (const date of [
      "2026-02-29",
      "2026-13-01",
      "2026-12-32",
      "17-12-2026",
      "2026-12-17T10:00Z",
    ])
      assert.isFalse(isDate(date), date)
  })
})
