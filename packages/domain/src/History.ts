import { Schema } from "effect"
import { Expense, ExpenseId } from "./Expenses.ts"
import { Currency } from "./Money.ts"
import { CalendarDate } from "./Schemas.ts"
import { SettlementId } from "./Settlements.ts"
import { Person } from "./User.ts"

/** A payment as one line of a history. */
export class Payment extends Schema.Class<Payment>("@settle/domain/Payment")({
  /** Only the two people involved can open it. */
  id: SettlementId,
  from: Person,
  to: Person,
  currency: Currency,
  /** In a group's history, only the part that applies to that group. */
  amount: Schema.Int,
  paidOn: CalendarDate,
  /** Part of a payment that also covered other places. */
  coversSeveralPlaces: Schema.Boolean,
}) {}

export const HistoryEntry = Schema.Union([
  Schema.Struct({ type: Schema.Literal("expense"), expense: Expense }),
  Schema.Struct({ type: Schema.Literal("payment"), payment: Payment }),
])
export type HistoryEntry = typeof HistoryEntry.Type

export const HistoryEntryId = Schema.Union([ExpenseId, SettlementId])
export type HistoryEntryId = typeof HistoryEntryId.Type

/** Newest first. */
export class HistoryPage extends Schema.Class<HistoryPage>("@settle/domain/HistoryPage")({
  entries: Schema.Array(HistoryEntry),
  hasMore: Schema.Boolean,
}) {}
