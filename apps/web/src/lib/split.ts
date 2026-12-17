import {
  type Currency,
  type ExpenseShare,
  FULL_PERCENTAGE,
  type Split,
  type SplitMethod,
  splitExpense,
  type UserId,
} from "@settle/domain"
import { Array as Arr, Result } from "effect"
import { formatAmountText, formatMoney, parseAmount } from "./money.ts"

/** What someone has entered so far, which may not add up yet. */
export interface SplitDraft {
  readonly method: SplitMethod
  /** Everyone is included until they are left out. */
  readonly leftOut: ReadonlyArray<UserId>
  readonly percentages: Readonly<Record<UserId, string>>
  readonly amounts: Readonly<Record<UserId, string>>
}

export const emptySplit: SplitDraft = {
  method: "equal",
  leftOut: [],
  percentages: {},
  amounts: {},
}

export interface SplitResult {
  /** `null` while there is a problem. */
  readonly split: Split | null
  readonly shares: ReadonlyArray<ExpenseShare>
  readonly problem: string | null
}

/** `33.34` becomes 3334. `null` if it is not a percentage. */
const parsePercentage = (text: string): number | null => {
  // The euro also has two decimals, and the same rules for commas apply.
  const basisPoints = text.trim() === "" ? 0 : parseAmount(text, "EUR")
  return basisPoints !== null && basisPoints <= 100 * FULL_PERCENTAGE ? basisPoints : null
}

export const formatPercentage = (basisPoints: number): string => `${basisPoints / 100}%`

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0)

/** Turns a draft into a split the server accepts, or says what is wrong with it. */
export const resolveSplit = (
  draft: SplitDraft,
  expense: {
    readonly id: string
    readonly people: ReadonlyArray<UserId>
    readonly amount: number
    readonly currency: Currency
  },
): SplitResult => {
  const { id, amount, currency } = expense
  const included = expense.people.filter((userId) => !draft.leftOut.includes(userId))
  const failed = (problem: string): SplitResult => ({ split: null, shares: [], problem })
  if (!Arr.isReadonlyArrayNonEmpty(included)) return failed("Include at least one person.")

  const finish = (split: Split): SplitResult => {
    const result = splitExpense({ id, amount, split })
    return Result.isSuccess(result)
      ? { split, shares: result.success, problem: null }
      : failed("The split does not add up.")
  }

  if (draft.method === "equal") return finish({ method: "equal", people: included })

  if (draft.method === "percentage") {
    const entered: Array<{ userId: UserId; basisPoints: number }> = []
    for (const userId of included) {
      const basisPoints = parsePercentage(draft.percentages[userId] ?? "")
      if (basisPoints === null) return failed("Enter percentages with up to 2 decimals.")
      // Nobody can have a share of nothing. It means the same as being left out.
      if (basisPoints > 0) entered.push({ userId, basisPoints })
    }
    const total = sum(entered.map((share) => share.basisPoints))
    const left = FULL_PERCENTAGE - total
    if (left !== 0 || !Arr.isReadonlyArrayNonEmpty(entered)) {
      const rest =
        left > 0 ? `${formatPercentage(left)} left` : `${formatPercentage(-left)} too much`
      return failed(`${formatPercentage(total)} of 100%, ${rest}`)
    }
    return finish({ method: "percentage", shares: entered })
  }

  const entered: Array<{ userId: UserId; amount: number }> = []
  for (const userId of included) {
    const text = draft.amounts[userId] ?? ""
    const share = text.trim() === "" ? 0 : parseAmount(text, currency)
    if (share === null) return failed("One of the amounts is not valid.")
    if (share > 0) entered.push({ userId, amount: share })
  }
  const total = sum(entered.map((share) => share.amount))
  const left = amount - total
  if (left !== 0 || !Arr.isReadonlyArrayNonEmpty(entered)) {
    const rest = `${formatMoney(left, currency)} ${left > 0 ? "left" : "too much"}`
    return failed(`${formatMoney(total, currency)} of ${formatMoney(amount, currency)}, ${rest}`)
  }
  return finish({ method: "custom", shares: entered })
}

/**
 * Changes the method. The first time, the fields start with an equal split, so
 * there is something that adds up to adjust.
 */
export const withMethod = (
  draft: SplitDraft,
  method: SplitMethod,
  expense: Parameters<typeof resolveSplit>[1],
): SplitDraft => {
  const equally = (amount: number) =>
    resolveSplit({ ...draft, method: "equal" }, { ...expense, amount }).shares
  const isEmpty = (fields: Readonly<Record<UserId, string>>) =>
    Object.values(fields).every((text) => text.trim() === "")

  if (method === "percentage" && isEmpty(draft.percentages)) {
    const shares = equally(FULL_PERCENTAGE)
    const percentages = Object.fromEntries(
      shares.map((share) => [share.userId, String(share.amount / 100)]),
    )
    return { ...draft, method, percentages }
  }
  if (method === "custom" && isEmpty(draft.amounts) && expense.amount > 0) {
    const amounts = Object.fromEntries(
      equally(expense.amount).map((share) => [
        share.userId,
        formatAmountText(share.amount, expense.currency),
      ]),
    )
    return { ...draft, method, amounts }
  }
  return { ...draft, method }
}

/** The draft for editing a saved expense. */
export const draftFromShares = (
  expense: {
    readonly splitMethod: SplitMethod
    readonly shares: ReadonlyArray<ExpenseShare>
    readonly currency: Currency
  },
  people: ReadonlyArray<UserId>,
): SplitDraft => {
  const { splitMethod, shares, currency } = expense
  return {
    method: splitMethod,
    leftOut: people.filter((userId) => !shares.some((share) => share.userId === userId)),
    percentages:
      splitMethod === "percentage"
        ? Object.fromEntries(
            shares.map((share) => [share.userId, String((share.basisPoints ?? 0) / 100)]),
          )
        : {},
    amounts:
      splitMethod === "custom"
        ? Object.fromEntries(
            shares.map((share) => [share.userId, formatAmountText(share.amount, currency)]),
          )
        : {},
  }
}
