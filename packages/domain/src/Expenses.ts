import { Schema } from "effect"
import { Amount, Currency } from "./Money.ts"
import { ExpenseShare, Split } from "./Split.ts"
import { Person, UserId } from "./User.ts"

export const ExpenseId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ExpenseId"))
export type ExpenseId = typeof ExpenseId.Type

/** A calendar date with no time or time zone, such as `2026-12-17`. */
export const CalendarDate = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((text) => {
    const date = new Date(`${text}T00:00:00Z`)
    const exists = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
    return exists || "Expected a date that exists"
  }),
)

const details = {
  description: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(200),
  ),
  amount: Amount,
  currency: Currency,
  paidBy: UserId,
  spentOn: CalendarDate,
}

/** What someone fills in when adding or editing an expense. */
export const ExpenseInput = Schema.Struct({ ...details, split: Split })
export type ExpenseInput = typeof ExpenseInput.Type

export class Expense extends Schema.Class<Expense>("@settle/domain/Expense")({
  id: ExpenseId,
  ...details,
  splitMethod: Schema.Literals(["equal", "percentage", "custom"]),
  shares: Schema.Array(ExpenseShare),
  /** Everyone the expense could be split between, including those left out. */
  people: Schema.Array(Person),
  /** The only person who may edit or delete it. */
  createdBy: UserId,
  /** Goes up with each edit. Send it back when editing. */
  version: Schema.Int,
}) {}

/** Newest first. */
export class ExpensePage extends Schema.Class<ExpensePage>("@settle/domain/ExpensePage")({
  expenses: Schema.Array(Expense),
  hasMore: Schema.Boolean,
}) {}

/** The expense does not exist, was deleted, or is none of your business. */
export class ExpenseNotFound extends Schema.TaggedError<ExpenseNotFound>()(
  "ExpenseNotFound",
  {},
  { httpApiStatus: 404 },
) {}

export class NotExpenseCreator extends Schema.TaggedError<NotExpenseCreator>()(
  "NotExpenseCreator",
  {},
  { httpApiStatus: 403 },
) {}

/** Someone saved a newer version after you opened the expense. */
export class ExpenseChanged extends Schema.TaggedError<ExpenseChanged>()(
  "ExpenseChanged",
  {},
  { httpApiStatus: 409 },
) {}

/** The id already belongs to a different expense. */
export class ExpenseIdTaken extends Schema.TaggedError<ExpenseIdTaken>()(
  "ExpenseIdTaken",
  {},
  { httpApiStatus: 409 },
) {}

/** The payer, or someone in the split, has nothing to do with this expense. */
export class NotAParticipant extends Schema.TaggedError<NotAParticipant>()(
  "NotAParticipant",
  { userId: UserId },
  { httpApiStatus: 422 },
) {}
