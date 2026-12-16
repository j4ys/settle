import { createHmac, randomUUID } from "node:crypto"
import { NodeServices } from "@effect/platform-node"
import { Context, Effect, Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import type { SqlClient } from "effect/sql"
import { Auth } from "../../src/auth/Auth.ts"
import { DatabaseLayer } from "../../src/db/Database.ts"
import { Routes } from "../../src/http/Routes.ts"
import { testEnv } from "./env.ts"

const InfraLayer = Auth.layer.pipe(
  Layer.provideMerge(DatabaseLayer),
  Layer.provideMerge(NodeServices.layer),
)

/** The real app and database, called in memory instead of over a network port. */
export class TestApp extends Context.Service<
  TestApp,
  {
    request(path: string, init?: RequestInit): Effect.Effect<Response>
    /** Creates a user and returns a valid session cookie for them. */
    signUp(name: string): Effect.Effect<{ userId: string; email: string; cookie: string }>
  }
>()("@settle/server/test/TestApp") {
  static readonly layer = Layer.effect(
    TestApp,
    Effect.gen(function* () {
      const auth = yield* Auth
      const infra = yield* Effect.context<Auth | SqlClient.SqlClient>()

      const web = HttpRouter.toWebHandler(
        Routes.pipe(
          Layer.provide(Layer.succeedContext(infra)),
          Layer.provide(HttpServer.layerServices),
        ),
        { disableLogger: true },
      )
      yield* Effect.addFinalizer(() => Effect.promise(() => web.dispose()))

      return TestApp.of({
        request: (path, init) =>
          Effect.promise(() => web.handler(new Request(`${testEnv.APP_URL}${path}`, init))),

        signUp: (name) =>
          Effect.promise(async () => {
            const { internalAdapter, authCookies } = await auth.$context
            const email = `${randomUUID()}@example.com`
            // The same call Better Auth makes after a first Google login.
            const { user } = await internalAdapter.createOAuthUser(
              { name, email, emailVerified: true },
              { providerId: "google", accountId: randomUUID() },
            )
            const { token } = await internalAdapter.createSession(user.id)
            const signature = createHmac("sha256", testEnv.BETTER_AUTH_SECRET)
              .update(token)
              .digest("base64")
            const value = encodeURIComponent(`${token}.${signature}`)
            return { userId: user.id, email, cookie: `${authCookies.sessionToken.name}=${value}` }
          }),
      })
    }),
  ).pipe(Layer.provideMerge(InfraLayer))
}
