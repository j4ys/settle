import { randomUUID } from "node:crypto"
import { NodeServices } from "@effect/platform-node"
import { type InviteToken, SettleApi, UserId } from "@settle/domain"
import { Context, Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import type { SqlClient } from "effect/sql"
import type { Auth } from "../../src/auth/Auth.ts"
import type { Expenses } from "../../src/expenses/Expenses.ts"
import type { Friends } from "../../src/friends/Friends.ts"
import { Routes } from "../../src/http/Routes.ts"
import { Invites } from "../../src/invites/Invites.ts"
import { ServicesLayer } from "../../src/Services.ts"
import { inviterId, testEnv } from "./env.ts"
import { codeFor, fakeGoogleFetch, type GoogleAccount } from "./fakeGoogle.ts"

const InfraLayer = ServicesLayer.pipe(Layer.provideMerge(NodeServices.layer))

const cookiesFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ")

const make = Effect.gen(function* () {
  const invites = yield* Invites
  const infra = yield* Effect.context<Auth | Expenses | Friends | Invites | SqlClient.SqlClient>()

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      const original = globalThis.fetch
      globalThis.fetch = fakeGoogleFetch
      return original
    }),
    (original) =>
      Effect.sync(() => {
        globalThis.fetch = original
      }),
  )

  const web = HttpRouter.toWebHandler(
    Routes.pipe(
      Layer.provide(Layer.succeedContext(infra)),
      Layer.provide(HttpServer.layerServices),
    ),
    { disableLogger: true },
  )
  yield* Effect.addFinalizer(() => Effect.promise(() => web.dispose()))

  const send = (path: string, init?: RequestInit) =>
    web.handler(new Request(`${testEnv.APP_URL}${path}`, init))

  /** The typed API client, sending the given session cookie. */
  const client = (cookie = "") =>
    HttpApiClient.make(SettleApi, { baseUrl: testEnv.APP_URL }).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.Fetch, (input, init) => {
        const request = new Request(input, init)
        if (cookie !== "") request.headers.set("cookie", cookie)
        return web.handler(request)
      }),
    )

  /** Goes through the whole Google login. `error` is what the login page would show. */
  const signIn = (account: GoogleAccount, inviteToken?: InviteToken | string) =>
    Effect.promise(async () => {
      const start = await send("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "content-type": "application/json", origin: testEnv.APP_URL },
        body: JSON.stringify({
          provider: "google",
          callbackURL: "/",
          errorCallbackURL: "/login",
          additionalData: { inviteToken },
        }),
      })
      const { url } = (await start.json()) as { url: string }
      const query = new URLSearchParams({
        code: codeFor(account),
        state: new URL(url).searchParams.get("state") ?? "",
      })
      const finish = await send(`/api/auth/callback/google?${query}`, {
        headers: { cookie: cookiesFrom(start) },
      })
      const location = new URL(finish.headers.get("location") ?? "", testEnv.APP_URL)
      return { cookie: cookiesFrom(finish), error: location.searchParams.get("error") }
    })

  /** Signs up a new person with an invite, without accepting the friendship. */
  const signUp = Effect.fnUntraced(function* (name: string) {
    const account = { name, email: `${name.toLowerCase()}-${randomUUID()}@example.com` }
    const { token } = yield* invites.create(UserId.make(inviterId))
    const { cookie, error } = yield* signIn(account, token)
    if (error !== null) return yield* Effect.die(new Error(`Sign-up failed: ${error}`))
    const api = yield* client(cookie)
    return { account, cookie, api, me: yield* Effect.orDie(api.me.get()) }
  })

  return {
    send: (path: string, init?: RequestInit) => Effect.promise(() => send(path, init)),
    client,
    signIn,
    signUp,
  }
})

/** The real app and database, called in memory. Only Google is faked. */
export class TestApp extends Context.Service<TestApp, Effect.Success<typeof make>>()(
  "@settle/server/test/TestApp",
) {
  static readonly layer = Layer.effect(TestApp, make).pipe(Layer.provideMerge(InfraLayer))
}
