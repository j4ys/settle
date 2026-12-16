import { INVITE_REQUIRED } from "@settle/domain"
import { betterAuth } from "better-auth"
import { APIError, getOAuthState } from "better-auth/api"
import { Context, Effect, Layer, Redacted } from "effect"
import pg from "pg"
import * as Env from "../Env.ts"
import { Invites } from "../invites/Invites.ts"
import { schemaOptions } from "./options.ts"

const makeBetterAuth = (options: {
  readonly pool: pg.Pool
  readonly env: Effect.Success<typeof Env.authEnv>
  readonly maySignUp: (email: string, inviteToken: unknown) => Promise<boolean>
}) => {
  const { pool, env, maySignUp } = options
  return betterAuth({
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
    databaseHooks: {
      user: {
        create: {
          // Runs before every new account, however it is created. Signing in to
          // an existing account does not come through here.
          before: async (user) => {
            // The browser passes the token to `signIn.social` as `additionalData`.
            const state = await getOAuthState().catch(() => null)
            if (!user.emailVerified || !(await maySignUp(user.email, state?.inviteToken))) {
              throw new APIError("FORBIDDEN", {
                code: INVITE_REQUIRED,
                message: "An invite is needed to sign up",
              })
            }
          },
        },
      },
    },
    telemetry: { enabled: false },
  })
}

/** The Better Auth instance, with its own small connection pool. */
export class Auth extends Context.Service<Auth, ReturnType<typeof makeBetterAuth>>()(
  "@settle/server/Auth",
) {
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const env = yield* Env.authEnv
      const invites = yield* Invites
      const runPromise = Effect.runPromiseWith(yield* Effect.context())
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

      return makeBetterAuth({
        pool,
        env,
        maySignUp: (email, inviteToken) => runPromise(invites.maySignUp(email, inviteToken)),
      })
    }),
  )
}
