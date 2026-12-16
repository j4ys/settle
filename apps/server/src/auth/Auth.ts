import { betterAuth } from "better-auth"
import { Context, Effect, Layer, Redacted } from "effect"
import pg from "pg"
import * as Env from "../Env.ts"
import { schemaOptions } from "./options.ts"

const makeBetterAuth = (pool: pg.Pool, env: Effect.Success<typeof Env.authEnv>) =>
  betterAuth({
    ...schemaOptions,
    appName: "Settle",
    baseURL: env.appUrl.origin,
    basePath: "/api/auth",
    secret: Redacted.value(env.secret),
    database: pool,
    account: { ...schemaOptions.account, encryptOAuthTokens: true },
    socialProviders: {
      google: {
        clientId: env.googleClientId,
        clientSecret: Redacted.value(env.googleClientSecret),
        // Without this, Google silently reuses the last account.
        prompt: "select_account",
      },
    },
    advanced: {
      ...schemaOptions.advanced,
      // Cookies on localhost are shared between ports, so the default name
      // would clash with any other local app that uses Better Auth.
      cookiePrefix: "settle",
    },
    telemetry: { enabled: false },
  })

/** The Better Auth instance, with its own small connection pool. */
export class Auth extends Context.Service<Auth, ReturnType<typeof makeBetterAuth>>()(
  "@settle/server/Auth",
) {
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const env = yield* Env.authEnv
      const connectionString = Redacted.value(yield* Env.databaseUrl)

      const pool = yield* Effect.acquireRelease(
        Effect.sync(() => {
          const pool = new pg.Pool({ connectionString, max: 5, application_name: "settle-auth" })
          // An idle connection that drops would otherwise crash the process.
          pool.on("error", (error) =>
            console.error("Auth database connection lost:", error.message),
          )
          return pool
        }),
        (pool) => Effect.promise(() => pool.end()),
      )

      return makeBetterAuth(pool, env)
    }),
  )
}
