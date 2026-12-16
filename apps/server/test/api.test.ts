import { assert, layer } from "@effect/vitest"
import { Me, Unauthorized } from "@settle/domain"
import { Effect, Schema } from "effect"
import { TestApp } from "./support/TestApp.ts"

const body = <A, I>(response: Response, schema: Schema.Codec<A, I>) =>
  Effect.promise(() => response.json()).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.orDie,
  )

layer(TestApp.layer)("API", (it) => {
  it.effect("reports healthy when the database answers", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.request("/api/health")
      assert.strictEqual(response.status, 204)
    }),
  )

  it.effect("returns the signed-in user's own profile", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      yield* app.signUp("Ben")

      const response = yield* app.request("/api/me", { headers: { cookie: asha.cookie } })
      assert.strictEqual(response.status, 200)

      // Decoding also checks that the friend code is valid.
      const me = yield* body(response, Me)
      assert.strictEqual(me.id, asha.userId)
      assert.strictEqual(me.name, "Asha")
      assert.strictEqual(me.email, asha.email)
      assert.isNull(me.image)
    }),
  )

  it.effect("rejects requests without a session", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.request("/api/me")
      assert.strictEqual(response.status, 401)
      assert.strictEqual((yield* body(response, Unauthorized))._tag, "Unauthorized")
    }),
  )

  it.effect("rejects a session cookie with a bad signature", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const { cookie } = yield* app.signUp("Asha")
      const forged = cookie.replace(/\..*$/, `.${encodeURIComponent(btoa("x".repeat(32)))}`)
      const response = yield* app.request("/api/me", { headers: { cookie: forged } })
      assert.strictEqual(response.status, 401)
    }),
  )

  it.effect("sends people to Google to sign in", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.request("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5180" },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      })
      assert.strictEqual(response.status, 200)

      const url = new URL((yield* body(response, Schema.Struct({ url: Schema.String }))).url)
      assert.strictEqual(url.origin, "https://accounts.google.com")
      assert.strictEqual(
        url.searchParams.get("redirect_uri"),
        "http://localhost:5180/api/auth/callback/google",
      )
    }),
  )

  it.effect("does not allow email and password sign-up", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const response = yield* app.request("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:5180" },
        body: JSON.stringify({ name: "A", email: "a@example.com", password: "password1234" }),
      })
      assert.isAtLeast(response.status, 400)
    }),
  )
})
