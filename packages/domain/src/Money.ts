import { Schema } from "effect"

/** ISO 4217 codes the app accepts. */
export const Currency = Schema.Literals(
  // biome-ignore format: easier to read as a block
  [
    "AED", "AUD", "BDT", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD",
    "HUF", "IDR", "ILS", "INR", "JPY", "KES", "KRW", "KWD", "LKR", "MXN", "MYR", "NGN",
    "NOK", "NPR", "NZD", "PHP", "PKR", "PLN", "QAR", "SAR", "SEK", "SGD", "THB", "TRY",
    "TWD", "USD", "VND", "ZAR",
  ],
)
export type Currency = typeof Currency.Type

/**
 * A billion rupees, euros or dollars. The limit keeps `amount * 10000`, used for
 * percentages, inside the range where JavaScript numbers are exact.
 */
export const MAX_AMOUNT = 100_000_000_000

/** Money in the currency's smallest unit, such as paise or cents. Always more than zero. */
export const Amount = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_AMOUNT }))

/** What another person owes you in one currency. Negative when you owe them. Never zero. */
export class Balance extends Schema.Class<Balance>("@settle/domain/Balance")({
  currency: Currency,
  amount: Schema.Int,
}) {}
