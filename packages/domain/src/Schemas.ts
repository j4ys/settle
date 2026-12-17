import { Schema } from "effect"

/** A calendar date with no time or time zone, such as `2026-12-17`. */
export const CalendarDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((text) => {
    const date = new Date(`${text}T00:00:00Z`)
    const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
    return exists || "Expected a date that exists"
  }),
)

/** A calendar month, such as `2026-12`. */
export const Month = Schema.String.check(Schema.isPattern(/^\d{4}-(0[1-9]|1[0-2])$/))

/**
 * The browser picks the id of anything it creates, which makes a retry safe.
 * This means the id already belongs to something else, or to something deleted.
 */
export class IdTaken extends Schema.TaggedError<IdTaken>()("IdTaken", {}, { httpApiStatus: 409 }) {}
