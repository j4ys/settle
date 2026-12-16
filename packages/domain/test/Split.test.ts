import { assert, describe, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { Amount, MAX_AMOUNT, Split, splitExpense, UserId } from "../src/index.ts"

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`
const user = (n: number) => UserId.make(uuid(n))
const decodeSplit = Schema.decodeUnknownSync(Split)

/** Amounts by person, in the order given. Throws if the split does not add up. */
const amounts = (id: string, amount: number, split: Split) =>
  Result.getOrThrow(splitExpense({ id, amount, split })).map((share) => share.amount)

const equally = (count: number) =>
  decodeSplit({ method: "equal", people: Array.from({ length: count }, (_, n) => user(n)) })

const byPercentage = (basisPoints: ReadonlyArray<number>) =>
  decodeSplit({
    method: "percentage",
    shares: basisPoints.map((value, n) => ({ userId: user(n), basisPoints: value })),
  })

const custom = (values: ReadonlyArray<number>) =>
  decodeSplit({
    method: "custom",
    shares: values.map((amount, n) => ({ userId: user(n), amount })),
  })

const total = (values: ReadonlyArray<number>) => values.reduce((sum, value) => sum + value, 0)

const PeopleCount = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 40 }))
/** Where to cut 100% into pieces, which always gives percentages that add up. */
const Cuts = Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 9_999 })))

const percentagesFrom = (cuts: ReadonlyArray<number>) => {
  const edges = [0, ...new Set(cuts), 10_000].sort((a, b) => a - b)
  return edges.slice(1).map((edge, i) => edge - (edges[i] ?? 0))
}

describe("splitExpense", () => {
  it.prop(
    "splits equally: nothing is lost and nobody pays over one unit more than another",
    { id: Schema.String.check(Schema.isUUID()), amount: Amount, count: PeopleCount },
    ({ id, amount, count }) => {
      const result = amounts(id, amount, equally(count))
      assert.strictEqual(total(result), amount)
      assert.isAtMost(Math.max(...result) - Math.min(...result), 1)
    },
  )

  it.prop(
    "splits by percentage: nothing is lost and everyone is within one unit of the exact amount",
    { id: Schema.String.check(Schema.isUUID()), amount: Amount, cuts: Cuts },
    ({ id, amount, cuts }) => {
      const percentages = percentagesFrom(cuts)
      const result = amounts(id, amount, byPercentage(percentages))
      assert.strictEqual(total(result), amount)
      result.forEach((share, n) => {
        // BigInt, so the check does not rely on the arithmetic it is checking.
        const exact = BigInt(amount) * BigInt(percentages[n] ?? 0)
        const difference = BigInt(share) * 10_000n - exact
        assert.isTrue(difference > -10_000n && difference < 10_000n)
      })
    },
  )

  it.prop(
    "does not depend on the order people are listed in",
    { id: Schema.String.check(Schema.isUUID()), amount: Amount, cuts: Cuts },
    ({ id, amount, cuts }) => {
      const split = byPercentage(percentagesFrom(cuts))
      if (split.method !== "percentage") throw new Error("unreachable")
      const [first, ...rest] = split.shares
      const moved = decodeSplit({ method: "percentage", shares: [...rest, first] })
      const [a, ...others] = amounts(id, amount, split)
      assert.deepStrictEqual(amounts(id, amount, moved), [...others, a])
    },
  )

  it("handles the largest amount exactly", () => {
    assert.strictEqual(
      total(amounts(uuid(1), MAX_AMOUNT, byPercentage([3_333, 6_667]))),
      MAX_AMOUNT,
    )
    assert.deepStrictEqual(
      amounts(uuid(1), MAX_AMOUNT, byPercentage([3_333, 6_667])),
      [33_330_000_000, 66_670_000_000],
    )
  })

  it("gives the same answer every time for the same expense", () => {
    const once = amounts(uuid(7), 100_00, equally(3))
    assert.deepStrictEqual([...once].sort(), [33_33, 33_33, 33_34])
    assert.deepStrictEqual(amounts(uuid(7), 100_00, equally(3)), once)
  })

  it("spreads the extra unit fairly over many expenses", () => {
    const extras = [0, 0, 0]
    for (let n = 0; n < 3_000; n++) {
      amounts(uuid(n), 100, equally(3)).forEach((amount, person) => {
        if (amount === 34) extras[person] = (extras[person] ?? 0) + 1
      })
    }
    for (const count of extras) assert.closeTo(count, 1_000, 100)
  })

  it("gives the extra unit to whoever lost the most to rounding", () => {
    // Exactly 0.5, 0.2 and 0.3 of a unit, so the first person gets it.
    assert.deepStrictEqual(amounts(uuid(1), 1, byPercentage([5_000, 2_000, 3_000])), [1, 0, 0])
  })

  it("keeps custom amounts as they are", () => {
    assert.deepStrictEqual(amounts(uuid(1), 999_00, custom([499_00, 500_00])), [499_00, 500_00])
  })

  it("says by how much a split is off", () => {
    const failure = (split: Split, amount: number) => {
      const { expected, actual } = Result.getOrThrow(
        Result.flip(splitExpense({ id: uuid(1), amount, split })),
      )
      return { expected, actual }
    }
    assert.deepStrictEqual(failure(byPercentage([4_000, 5_000]), 100), {
      expected: 10_000,
      actual: 9_000,
    })
    assert.deepStrictEqual(failure(custom([3_000_00, 1_500_00]), 4_000_00), {
      expected: 4_000_00,
      actual: 4_500_00,
    })
  })

  it("rejects splits that make no sense before any maths", () => {
    const [a, b] = [user(1), user(2)]
    for (const split of [
      { method: "equal", people: [] },
      { method: "equal", people: [a, a] },
      { method: "percentage", shares: [{ userId: a, basisPoints: 0 }] },
      { method: "percentage", shares: [{ userId: a, basisPoints: 10_001 }] },
      { method: "percentage", shares: [{ userId: a, basisPoints: 33.5 }] },
      {
        method: "custom",
        shares: [
          { userId: a, amount: -100 },
          { userId: b, amount: 200 },
        ],
      },
      {
        method: "custom",
        shares: [
          { userId: a, amount: 1 },
          { userId: a, amount: 2 },
        ],
      },
    ]) {
      assert.throws(() => decodeSplit(split), undefined, undefined, JSON.stringify(split))
    }
  })
})
