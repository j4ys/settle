import { assert, layer } from "@effect/vitest"
import { FriendCode, InviteToken } from "@settle/domain"
import { Effect } from "effect"
import { TestApp } from "./support/TestApp.ts"

layer(TestApp.layer)("Limits", (it) => {
  it.effect("stop one person from guessing friend codes", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const ben = yield* app.signUp("Ben")
      const friendCode = FriendCode.make("ZZZZZZZZ")
      const lookup = Effect.flip(asha.api.friends.lookup({ params: { friendCode } }))
      const request = Effect.flip(asha.api.friends.sendRequest({ payload: { friendCode } }))

      for (let i = 0; i < 15; i++) {
        assert.strictEqual((yield* lookup)._tag, "PersonNotFound")
        assert.strictEqual((yield* request)._tag, "PersonNotFound")
      }
      assert.strictEqual((yield* lookup)._tag, "TooManyRequests")
      assert.strictEqual((yield* request)._tag, "TooManyRequests")

      const other = yield* Effect.flip(ben.api.friends.lookup({ params: { friendCode } }))
      assert.strictEqual(other._tag, "PersonNotFound")
    }),
  )

  it.effect("stop one person from guessing invites", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const payload = { token: InviteToken.make("x".repeat(43)) }
      const accept = Effect.flip(asha.api.invites.accept({ payload }))
      for (let i = 0; i < 30; i++) assert.strictEqual((yield* accept)._tag, "InviteNotFound")
      assert.strictEqual((yield* accept)._tag, "TooManyRequests")
    }),
  )
})
