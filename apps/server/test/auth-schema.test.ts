import { assert, layer } from "@effect/vitest"
import { getMigrations } from "better-auth/db/migration"
import { Effect } from "effect"
import { Auth } from "../src/auth/Auth.ts"
import { TestApp } from "./support/TestApp.ts"

layer(TestApp.layer)("Auth schema", (it) => {
  it.effect("our migrations create every table and column Better Auth needs", () =>
    Effect.gen(function* () {
      const auth = yield* Auth
      const pending = yield* Effect.promise(() => getMigrations(auth.options))
      assert.deepStrictEqual(pending.toBeCreated, [])
      assert.deepStrictEqual(pending.toBeAdded, [])
    }),
  )
})
