import { assert, layer } from "@effect/vitest"
import { Effect } from "effect"
import { TestApp } from "./support/TestApp.ts"

layer(TestApp.layer)("API", (it) => {
  it.effect("reports healthy when the database answers", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.send("/api/health")
      assert.strictEqual(response.status, 204)
    }),
  )

  it.effect("returns the signed-in user's own profile", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      yield* app.signUp("Ben")

      const me = yield* asha.api.me.get()
      assert.strictEqual(me.name, "Asha")
      assert.strictEqual(me.email, asha.account.email)
    }),
  )

  it.effect("rejects requests without a session", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const api = yield* app.client()
      const errors = [
        yield* Effect.flip(api.me.get()),
        yield* Effect.flip(api.friends.overview()),
        yield* Effect.flip(api.invites.create()),
      ]
      assert.deepStrictEqual(
        errors.map((error) => error._tag),
        ["Unauthorized", "Unauthorized", "Unauthorized"],
      )
    }),
  )

  it.effect("rejects a session cookie with a bad signature", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const { cookie } = yield* app.signUp("Asha")
      const forged = cookie.replace(/(settle\.session_token=[^.]+\.)[^;]+/, "$1Zm9yZ2Vk")
      assert.notStrictEqual(forged, cookie)
      const api = yield* app.client(forged)
      const error = yield* Effect.flip(api.me.get())
      assert.strictEqual(error._tag, "Unauthorized")
    }),
  )

  it.effect("does not allow email and password sign-up", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.send("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5180" },
        body: JSON.stringify({
          name: "A",
          email: "owner@example.com",
          password: "password1234",
        }),
      })
      assert.isAtLeast(response.status, 400)
    }),
  )
})
