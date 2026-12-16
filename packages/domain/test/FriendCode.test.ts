import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"
import { FriendCode, formatFriendCode, friendCodeFromBytes } from "../src/index.ts"

const isFriendCode = Schema.is(FriendCode)

describe("FriendCode", () => {
  it("turns any random bytes into a valid code", () => {
    for (let byte = 0; byte < 256; byte++) {
      assert.isTrue(isFriendCode(friendCodeFromBytes(new Uint8Array(8).fill(byte))))
    }
  })

  it("rejects the wrong number of bytes", () => {
    assert.throws(() => friendCodeFromBytes(new Uint8Array(7)), RangeError)
  })

  it("rejects letters that are easy to misread, and wrong lengths", () => {
    for (const code of ["ILOU0000", "7K2MQ9X", "7K2MQ9XDD", "7k2mq9xd", "7K2M-Q9XD"]) {
      assert.isFalse(isFriendCode(code), code)
    }
  })

  it("formats a code in two halves", () => {
    assert.strictEqual(formatFriendCode(FriendCode.make("7K2MQ9XD")), "7K2M-Q9XD")
  })
})
