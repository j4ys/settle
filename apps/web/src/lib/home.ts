import type { OpenBalance } from "@settle/domain"

export type Mood = "happy" | "worried" | "asleep"

/**
 * Worried when you owe more than you are owed in any currency, happy when you do
 * not, and asleep when there is nothing left to settle.
 */
export const moodOf = (balances: ReadonlyArray<Pick<OpenBalance, "currency" | "amount">>): Mood => {
  if (balances.length === 0) return "asleep"
  const totals = new Map<string, number>()
  for (const { currency, amount } of balances) {
    totals.set(currency, (totals.get(currency) ?? 0) + amount)
  }
  return [...totals.values()].some((total) => total < 0) ? "worried" : "happy"
}

/** Open for more than a month. */
export const isOld = ({ since }: Pick<OpenBalance, "since">, today: string): boolean => {
  const days = (Date.parse(today) - Date.parse(since)) / 86_400_000
  return days > 31
}

/**
 * Largest first within a currency, and the currency with the most balances
 * first. Amounts in different currencies cannot be compared.
 */
export const byCurrency = <B extends Pick<OpenBalance, "currency" | "amount">>(
  balances: ReadonlyArray<B>,
): ReadonlyArray<B> => {
  const count = (currency: string) =>
    balances.filter((balance) => balance.currency === currency).length
  return [...balances].sort(
    (a, b) =>
      count(b.currency) - count(a.currency) ||
      a.currency.localeCompare(b.currency) ||
      Math.abs(b.amount) - Math.abs(a.amount),
  )
}
