import { type Balance, type Currency, MAX_AMOUNT } from "@settle/domain"

// Rupees are grouped as 1,24,000. "en" writes out ambiguous symbols, such as A$ and CA$.
const formatterFor = (currency: Currency) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", { style: "currency", currency })

const formatters = new Map<Currency, Intl.NumberFormat>()
const getFormatter = (currency: Currency) => {
  const formatter = formatters.get(currency) ?? formatterFor(currency)
  formatters.set(currency, formatter)
  return formatter
}

/** How many decimals the currency has: 2 for most, 0 for yen, 3 for Kuwaiti dinar. */
export const decimalsOf = (currency: Currency): number =>
  getFormatter(currency).resolvedOptions().maximumFractionDigits ?? 2

/** `₹1,333.34`. The sign is dropped, because words always say the direction. */
export const formatMoney = (amount: number, currency: Currency): string =>
  getFormatter(currency).format(Math.abs(amount) / 10 ** decimalsOf(currency))

export const symbolOf = (currency: Currency): string =>
  getFormatter(currency)
    .formatToParts(0)
    .find((part) => part.type === "currency")?.value ?? currency

const currencyNames = new Intl.DisplayNames("en", { type: "currency" })
export const nameOfCurrency = (currency: Currency): string => currencyNames.of(currency) ?? currency

/** `4,000.00`, as it looks in an amount field. */
export const formatAmountText = (amount: number, currency: Currency): string =>
  getFormatter(currency)
    .formatToParts(amount / 10 ** decimalsOf(currency))
    .filter((part) => part.type !== "currency" && part.type !== "literal")
    .map((part) => part.value)
    .join("")

/**
 * Reads a typed amount as a whole number of the smallest unit, or `null` if it
 * is not an amount. Some phone keypads only offer a comma, so `12,50` is twelve
 * and a half, while the comma in `4,000` separates thousands.
 */
export const parseAmount = (text: string, currency: Currency): number | null => {
  const decimals = decimalsOf(currency)
  let plain = text.replace(/\s/g, "")
  const commaIsDecimal = /^\d*,\d{1,2}$/.test(plain) && decimals > 0
  plain = commaIsDecimal ? plain.replace(",", ".") : plain.replaceAll(",", "")

  const match = /^(\d*)(?:\.(\d*))?$/.exec(plain)
  const [, whole = "", fraction = ""] = match ?? []
  if (match === null || whole + fraction === "" || fraction.length > decimals) return null
  const amount = Number(whole + fraction.padEnd(decimals, "0"))
  return amount <= MAX_AMOUNT ? amount : null
}

/** Adds up what you owe and what you are owed, separately for each currency. */
export const totalsOf = (people: ReadonlyArray<{ readonly balances: ReadonlyArray<Balance> }>) => {
  const owe = new Map<Currency, number>()
  const owed = new Map<Currency, number>()
  for (const { currency, amount } of people.flatMap((person) => person.balances)) {
    const side = amount < 0 ? owe : owed
    side.set(currency, (side.get(currency) ?? 0) + Math.abs(amount))
  }
  const list = (side: Map<Currency, number>) =>
    [...side]
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((a, b) => b.amount - a.amount)
  return { owe: list(owe), owed: list(owed) }
}
