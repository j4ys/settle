import {
  allocateSettlement,
  type Currency,
  type GroupId,
  type PersonDetail,
  type SettlementScope,
} from "@settle/domain"
import { Result } from "effect"

/** Stands for "outside any group" in addresses and lists of places. */
export const ONE_TO_ONE = "one-to-one"

/** A place where something is still open in one currency. */
export interface OpenPlace {
  readonly key: GroupId | typeof ONE_TO_ONE
  readonly name: string
  /** Negative when you owe them, like every balance. */
  readonly balance: number
}

export const openPlaces = (detail: PersonDetail, currency: Currency): ReadonlyArray<OpenPlace> =>
  detail.places.flatMap(({ group, balances }) =>
    balances
      .filter((balance) => balance.currency === currency)
      .map(({ amount }) => ({
        key: group?.id ?? ONE_TO_ONE,
        name: group?.name ?? "One-to-one",
        balance: amount,
      })),
  )

/** Every currency with something open, even if it adds up to zero overall. */
export const openCurrencies = (detail: PersonDetail): ReadonlyArray<Currency> => [
  ...new Set(
    [...detail.balances, ...detail.places.flatMap((place) => place.balances)].map(
      (balance) => balance.currency,
    ),
  ),
]

export const sumOf = (places: ReadonlyArray<OpenPlace>): number =>
  places.reduce((sum, place) => sum + place.balance, 0)

export const scopeOf = (key: OpenPlace["key"] | null): SettlementScope =>
  key === null
    ? { type: "everything" }
    : key === ONE_TO_ONE
      ? { type: "oneToOne" }
      : { type: "group", groupId: key }

/**
 * How a payment is divided between places, exactly as the server will do it.
 * A part is negative where the receiver owed the payer. `null` if it is more
 * than what is owed.
 */
export const previewPayment = (
  places: ReadonlyArray<OpenPlace>,
  amount: number,
): ReadonlyArray<{ readonly name: string; readonly amount: number }> | null => {
  const direction = sumOf(places) < 0 ? -1 : 1
  const result = allocateSettlement(
    places.map(({ key, balance }) => ({
      groupId: key === ONE_TO_ONE ? null : key,
      owed: balance * direction,
    })),
    amount,
  )
  if (Result.isFailure(result)) return null
  return result.success.map((part) => ({
    name: places.find(({ key }) => key === (part.groupId ?? ONE_TO_ONE))?.name ?? "",
    amount: part.amount,
  }))
}
