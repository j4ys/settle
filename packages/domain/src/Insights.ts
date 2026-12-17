import { Schema } from "effect"
import { Category } from "./Categories.ts"
import { ExpenseId } from "./Expenses.ts"
import { GroupRef } from "./Groups.ts"
import { HistoryEntry } from "./History.ts"
import { Balance, Currency } from "./Money.ts"
import { CalendarDate, Month } from "./Schemas.ts"
import { Person, UserId } from "./User.ts"

/** What one person owes you in one currency. Negative when you owe them. */
export class OpenBalance extends Schema.Class<OpenBalance>("@settle/domain/OpenBalance")({
  person: Person,
  ...Balance.fields,
  /** The first day since when the same person has owed the other. */
  since: CalendarDate,
}) {}

/** Your own share of what was spent in one month, place and category. */
export class Spending extends Schema.Class<Spending>("@settle/domain/Spending")({
  month: Month,
  currency: Currency,
  category: Category,
  /** `null` for one-to-one. */
  group: Schema.NullOr(GroupRef),
  amount: Schema.Int,
  /** How many expenses that is. */
  expenses: Schema.Int,
}) {}

/** One of your expenses, seen as your own spending. */
export class SpendingItem extends Schema.Class<SpendingItem>("@settle/domain/SpendingItem")({
  id: ExpenseId,
  description: Schema.String,
  category: Category,
  group: Schema.NullOr(GroupRef),
  spentOn: CalendarDate,
  currency: Currency,
  /** Your share, not the whole expense. */
  amount: Schema.Int,
  /** False after you leave the group. It was still your money. */
  canOpen: Schema.Boolean,
}) {}

export class GroupRecap extends Schema.Class<GroupRecap>("@settle/domain/GroupRecap")({
  group: GroupRef,
  /** Members, and anyone who paid for something and has left. */
  people: Schema.Array(Person),
  expenses: Schema.Int,
  firstDay: CalendarDate,
  lastDay: CalendarDate,
  /** The currency used most comes first. */
  totals: Schema.Array(Balance),
  /** The largest expense in each currency, in the same order. */
  biggest: Schema.Array(
    Schema.Struct({
      id: ExpenseId,
      description: Schema.String,
      currency: Currency,
      amount: Schema.Int,
      paidBy: UserId,
    }),
  ),
  /** How many expenses each person paid for, most first. */
  payers: Schema.Array(Schema.Struct({ userId: UserId, times: Schema.Int })),
}) {}

export const Award = Schema.Union([
  /** Paid the most, in the currency used most that month. */
  Schema.Struct({
    type: Schema.Literal("biggestSpender"),
    person: Person,
    currency: Currency,
    amount: Schema.Int,
  }),
  /** Took the fewest days, on average, to get back to even. */
  Schema.Struct({
    type: Schema.Literal("fastestToSettle"),
    person: Person,
    days: Schema.Int,
  }),
])
export type Award = typeof Award.Type

/** Everything on the home page. */
export class Dashboard extends Schema.Class<Dashboard>("@settle/domain/Dashboard")({
  /** Everyone you are not even with, including group members who are not friends. */
  balances: Schema.Array(OpenBalance),
  /** Tells "settled up" apart from "no expenses yet". */
  hasExpenses: Schema.Boolean,
  /** The latest additions anywhere, newest first. */
  recent: Schema.Array(HistoryEntry),
  /** This month and the six before it. */
  spending: Schema.Array(Spending),
  /** The group that was used last, once it has a few expenses. */
  recap: Schema.NullOr(GroupRecap),
  /** For this month, or the one before while there is nothing yet. */
  awards: Schema.NullOr(Schema.Struct({ month: Month, list: Schema.NonEmptyArray(Award) })),
}) {}

/** The group has no expenses yet. */
export class NothingToRecap extends Schema.TaggedError<NothingToRecap>()(
  "NothingToRecap",
  {},
  { httpApiStatus: 404 },
) {}
