import { Result, Schema } from "effect"
import { GroupId, GroupRef } from "./Groups.ts"
import { Currency } from "./Money.ts"
import { CalendarDate } from "./Schemas.ts"
import { Person, UserId } from "./User.ts"

export const SettlementId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("SettlementId"))
export type SettlementId = typeof SettlementId.Type

/** What a payment covers: everything between two people, or one place. */
export const SettlementScope = Schema.Union([
  Schema.Struct({ type: Schema.Literal("everything") }),
  Schema.Struct({ type: Schema.Literal("oneToOne") }),
  Schema.Struct({ type: Schema.Literal("group"), groupId: GroupId }),
])
export type SettlementScope = typeof SettlementScope.Type

export const SettlementInput = Schema.Struct({
  /** The other person. */
  personId: UserId,
  /** Who handed over the money: you or the other person. */
  paidBy: UserId,
  currency: Currency,
  amount: Schema.Int.check(Schema.isGreaterThan(0)),
  scope: SettlementScope,
  paidOn: CalendarDate,
})
export type SettlementInput = typeof SettlementInput.Type

/** The part of a payment that applies to one place. */
export class SettlementPart extends Schema.Class<SettlementPart>("@settle/domain/SettlementPart")({
  /** `null` for one-to-one. */
  group: Schema.NullOr(GroupRef),
  /** Negative where the receiver owed the payer, which makes the payment smaller. */
  amount: Schema.Int,
}) {}

/** A recorded payment, as its two people see it. */
export class Settlement extends Schema.Class<Settlement>("@settle/domain/Settlement")({
  id: SettlementId,
  from: Person,
  to: Person,
  currency: Currency,
  amount: Schema.Int,
  paidOn: CalendarDate,
  createdBy: UserId,
  parts: Schema.Array(SettlementPart),
}) {}

export class SettlementNotFound extends Schema.TaggedError<SettlementNotFound>()(
  "SettlementNotFound",
  {},
  { httpApiStatus: 404 },
) {}

/**
 * The payment is more than the payer owes. The app checks this while you type,
 * so it usually means the balance has changed since.
 */
export class MoreThanOwed extends Schema.TaggedError<MoreThanOwed>()(
  "MoreThanOwed",
  { owed: Schema.Int },
  { httpApiStatus: 409 },
) {}

/** What the payer owes the receiver in one place. Negative if it is the other way round. */
export interface OwedInPlace {
  readonly groupId: GroupId | null
  readonly owed: number
}

const orderOf = (groupId: GroupId | null) => groupId ?? ""

/**
 * Divides one payment between the places where two people owe each other money.
 *
 * Paying everything clears every place, including those where the receiver owes
 * the payer. Paying less goes to the places where the payer owes money, largest
 * debt first. The browser uses this for its preview and the server for what it
 * saves.
 */
export const allocateSettlement = (
  places: ReadonlyArray<OwedInPlace>,
  amount: number,
): Result.Result<
  ReadonlyArray<{ readonly groupId: GroupId | null; readonly amount: number }>,
  MoreThanOwed
> => {
  const owed = places.reduce((sum, place) => sum + place.owed, 0)
  if (amount > owed) return Result.fail(new MoreThanOwed({ owed: Math.max(owed, 0) }))

  if (amount === owed) {
    return Result.succeed(
      places
        .filter((place) => place.owed !== 0)
        .map((place) => ({ groupId: place.groupId, amount: place.owed })),
    )
  }

  const debts = places
    .filter((place) => place.owed > 0)
    .sort((a, b) => b.owed - a.owed || (orderOf(a.groupId) < orderOf(b.groupId) ? -1 : 1))
  const parts: Array<{ groupId: GroupId | null; amount: number }> = []
  let left = amount
  for (const { groupId, owed } of debts) {
    if (left === 0) break
    const part = Math.min(left, owed)
    parts.push({ groupId, amount: part })
    left -= part
  }
  return Result.succeed(parts)
}
