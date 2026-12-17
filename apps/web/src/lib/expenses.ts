import {
  type Expense,
  type ExpenseInput,
  type ExpenseShare,
  splitExpense,
  type UserId,
} from "@settle/domain"
import { Result } from "effect"

/** What an expense means for one person. */
export type Impact =
  | { readonly type: "lent"; readonly amount: number }
  | { readonly type: "borrowed"; readonly amount: number }
  /** They paid, but only for themselves. */
  | { readonly type: "ownCost" }
  | { readonly type: "notInvolved" }

export const impactOn = (
  me: UserId,
  expense: {
    readonly amount: number
    readonly paidBy: UserId
    readonly shares: ReadonlyArray<ExpenseShare>
  },
): Impact => {
  const share = expense.shares.find(({ userId }) => userId === me)?.amount ?? 0
  if (expense.paidBy === me) {
    const lent = expense.amount - share
    return lent > 0 ? { type: "lent", amount: lent } : { type: "ownCost" }
  }
  return share > 0 ? { type: "borrowed", amount: share } : { type: "notInvolved" }
}

const LAST_CURRENCY = "settle:last-currency"
export const getLastCurrency = (): string | null => localStorage.getItem(LAST_CURRENCY)
export const setLastCurrency = (currency: string): void =>
  localStorage.setItem(LAST_CURRENCY, currency)

/** Whether a saved expense already says what was just entered. */
export const isSaved = (expense: Expense, input: ExpenseInput): boolean => {
  const { split } = input
  if (
    expense.description !== input.description ||
    expense.amount !== input.amount ||
    expense.currency !== input.currency ||
    expense.paidBy !== input.paidBy ||
    expense.spentOn !== input.spentOn ||
    expense.category !== input.category ||
    expense.categoryPicked !== input.categoryPicked ||
    expense.splitMethod !== split.method
  ) {
    return false
  }
  const result = splitExpense({ id: expense.id, amount: input.amount, split })
  if (Result.isFailure(result) || result.success.length !== expense.shares.length) return false
  return result.success.every((entered) =>
    expense.shares.some(
      (saved) =>
        saved.userId === entered.userId &&
        saved.amount === entered.amount &&
        saved.basisPoints === entered.basisPoints,
    ),
  )
}
