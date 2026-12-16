import { assert, describe, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import { FriendCode, formatFriendCode, friendCodeFromBytes, parseFriendCode } from "../src/index.ts"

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

  it("reads codes however people write them", () => {
    const code = Option.some(FriendCode.make("7K1MQ0XD"))
    for (const text of [
      "7K1MQ0XD",
      "7K1M-Q0XD",
      " 7k1m q0xd\n",
      "7kLm-qOxd",
      "https://settle.example/add/7K1MQ0XD",
      "https://settle.example/add/7K1MQ0XD?from=qr",
    ]) {
      assert.deepStrictEqual(parseFriendCode(text), code, text)
    }
  })

  it("rejects text that is not a code", () => {
    for (const text of ["", "hello", "https://example.com", "7K1MQ0XD7K1MQ0XD"]) {
      assert.isTrue(Option.isNone(parseFriendCode(text)), text)
    }
  })
})
