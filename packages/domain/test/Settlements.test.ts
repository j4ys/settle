import { assert, describe, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { allocateSettlement, GroupId, type OwedInPlace } from "../src/index.ts"

const group = (n: number) =>
  GroupId.make(`00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`)
const [goa, flat] = [group(1), group(2)]

const allocate = (places: ReadonlyArray<OwedInPlace>, amount: number) =>
  Result.getOrThrow(allocateSettlement(places, amount))

const total = (values: ReadonlyArray<number>) => values.reduce((sum, value) => sum + value, 0)

/** The example from the docs: Asha owes Ben in Goa and one-to-one, Ben owes Asha in the flat. */
const example = [
  { groupId: null, owed: 180_00 },
  { groupId: flat, owed: -1_700_00 },
  { groupId: goa, owed: 4_666_67 },
]

const Owed = Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: -1e11, maximum: 1e11 })))
const Fraction = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))

describe("allocateSettlement", () => {
  it("clears every place when everything is paid", () => {
    assert.deepStrictEqual(allocate(example, 3_146_67), [
      { groupId: null, amount: 180_00 },
      { groupId: flat, amount: -1_700_00 },
      { groupId: goa, amount: 4_666_67 },
    ])
  })

  it("pays the largest debt first when less is paid", () => {
    assert.deepStrictEqual(allocate(example, 2_000_00), [{ groupId: goa, amount: 2_000_00 }])
    const debts = [
      { groupId: goa, owed: 100 },
      { groupId: flat, owed: 300 },
    ]
    assert.deepStrictEqual(allocate(debts, 350), [
      { groupId: flat, amount: 300 },
      { groupId: goa, amount: 50 },
    ])
  })

  it("refuses to pay more than is owed, and says how much that is", () => {
    const owed = (places: ReadonlyArray<OwedInPlace>, amount: number) =>
      Result.getOrThrow(Result.flip(allocateSettlement(places, amount))).owed
    assert.strictEqual(owed(example, 3_146_68), 3_146_67)
    assert.strictEqual(owed([], 1), 0)
    assert.strictEqual(owed([{ groupId: goa, owed: -500 }], 1), 0)
  })

  it.prop(
    "always adds up to the payment, and never turns a debt around",
    { owed: Owed, percent: Fraction },
    ({ owed, percent }) => {
      const places = owed.map((value, n) => ({ groupId: group(n), owed: value }))
      const net = total(owed)
      const amount = Math.ceil((Math.max(net, 0) * percent) / 100)
      if (amount === 0) return
      const parts = allocate(places, amount)
      assert.strictEqual(total(parts.map((part) => part.amount)), amount)
      for (const { groupId, amount: part } of parts) {
        const before = places.find((place) => place.groupId === groupId)?.owed ?? 0
        assert.notStrictEqual(part, 0)
        assert.strictEqual(Math.sign(part), Math.sign(before))
        assert.isAtMost(Math.abs(part), Math.abs(before))
      }
    },
  )
})
