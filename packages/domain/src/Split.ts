import { Array as Arr, Result, Schema } from "effect"
import { Amount } from "./Money.ts"
import { UserId } from "./User.ts"

/** 100% in basis points, which are hundredths of a percent. */
export const FULL_PERCENTAGE = 10_000

const eachPersonOnce = <A>(userIdOf: (item: A) => UserId) =>
  Schema.makeFilter<ReadonlyArray<A>>(
    (items) =>
      new Set(items.map(userIdOf)).size === items.length || "Each person can appear only once",
  )

const PercentageShare = Schema.Struct({
  userId: UserId,
  basisPoints: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: FULL_PERCENTAGE })),
})

const CustomShare = Schema.Struct({ userId: UserId, amount: Amount })

/** How an expense is divided. People who are left out simply do not appear. */
export const Split = Schema.Union([
  Schema.Struct({
    method: Schema.Literal("equal"),
    people: Schema.NonEmptyArray(UserId).check(eachPersonOnce((userId) => userId)),
  }),
  Schema.Struct({
    method: Schema.Literal("percentage"),
    shares: Schema.NonEmptyArray(PercentageShare).check(eachPersonOnce((share) => share.userId)),
  }),
  Schema.Struct({
    method: Schema.Literal("custom"),
    shares: Schema.NonEmptyArray(CustomShare).check(eachPersonOnce((share) => share.userId)),
  }),
])
export type Split = typeof Split.Type
export type SplitMethod = Split["method"]

/** The percentages are not 100%, or the custom amounts are not the expense amount. */
export class SplitDoesNotAddUp extends Schema.TaggedError<SplitDoesNotAddUp>()(
  "SplitDoesNotAddUp",
  {
    /** Basis points for a percentage split, money for a custom one. */
    expected: Schema.Int,
    actual: Schema.Int,
  },
  { httpApiStatus: 422 },
) {}

/** One person's part of an expense. */
export class ExpenseShare extends Schema.Class<ExpenseShare>("@settle/domain/ExpenseShare")({
  userId: UserId,
  /** Can be zero when a tiny expense is split between many people. */
  amount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  /** Set only for percentage splits. */
  basisPoints: Schema.NullOr(Schema.Int),
}) {}

/**
 * Not secure, just a cheap way to shuffle people differently for each expense.
 * FNV-1a, followed by the mixing step from MurmurHash3. Without that step, ids
 * that differ in one character give an order that clearly favours some people.
 */
const hash = (text: string): number => {
  let value = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193)
  }
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b)
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35)
  return (value ^ (value >>> 16)) >>> 0
}

/**
 * Divides an amount in proportion to the weights, without losing a unit. Every
 * share is rounded down, then the units left over go to the people who lost the
 * most to rounding. The expense id breaks ties, so it is not always the same
 * person who pays the extra unit.
 */
const divide = (
  expenseId: string,
  amount: number,
  weights: ReadonlyArray<{ readonly userId: UserId; readonly weight: number }>,
): ReadonlyArray<number> => {
  const total = sum(weights.map(({ weight }) => weight))
  const parts = weights.map(({ userId, weight }) => ({
    amount: Math.floor((amount * weight) / total),
    lost: (amount * weight) % total,
    order: hash(`${expenseId}:${userId}`),
    userId,
  }))
  const leftOver = amount - sum(parts.map((part) => part.amount))
  const byPriority = [...parts].sort(
    (a, b) => b.lost - a.lost || a.order - b.order || (a.userId < b.userId ? -1 : 1),
  )
  for (const part of byPriority.slice(0, leftOver)) part.amount += 1
  return parts.map((part) => part.amount)
}

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0)

/**
 * Works out what each person pays. The shares always add up to exactly `amount`.
 * The browser uses this for its preview and the server for what it saves, so the
 * two always agree.
 */
export const splitExpense = (expense: {
  readonly id: string
  readonly amount: number
  readonly split: Split
}): Result.Result<Arr.NonEmptyReadonlyArray<ExpenseShare>, SplitDoesNotAddUp> => {
  const { id, amount, split } = expense

  if (split.method === "custom") {
    const actual = sum(split.shares.map((share) => share.amount))
    if (actual !== amount) return Result.fail(new SplitDoesNotAddUp({ expected: amount, actual }))
    return Result.succeed(
      Arr.map(split.shares, (share) => new ExpenseShare({ ...share, basisPoints: null })),
    )
  }

  if (split.method === "percentage") {
    const actual = sum(split.shares.map((share) => share.basisPoints))
    if (actual !== FULL_PERCENTAGE) {
      return Result.fail(new SplitDoesNotAddUp({ expected: FULL_PERCENTAGE, actual }))
    }
  }

  const weights =
    split.method === "equal"
      ? Arr.map(split.people, (userId) => ({ userId, weight: 1, basisPoints: null }))
      : Arr.map(split.shares, (share) => ({ ...share, weight: share.basisPoints }))
  const amounts = divide(id, amount, weights)
  return Result.succeed(
    Arr.map(
      weights,
      ({ userId, basisPoints }, index) =>
        new ExpenseShare({ userId, amount: amounts[index] ?? 0, basisPoints }),
    ),
  )
}
