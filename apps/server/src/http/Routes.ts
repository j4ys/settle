import { CurrentUser, SettleApi } from "@settle/domain"
import { Effect, Layer } from "effect"
import { HttpEffect, HttpRouter } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { Auth } from "../auth/Auth.ts"
import { AuthenticationLayer } from "./Authentication.ts"

const SystemHandlers = HttpApiBuilder.group(
  SettleApi,
  "system",
  Effect.fn(function* (handlers) {
    const sql = yield* SqlClient.SqlClient
    return handlers.handleAll({
      health: () => sql`SELECT 1`.pipe(Effect.orDie, Effect.asVoid),
    })
  }),
)

const MeHandlers = HttpApiBuilder.group(
  SettleApi,
  "me",
  Effect.fn(function* (handlers) {
    return handlers.handleAll({
      get: () => CurrentUser,
    })
  }),
).pipe(Layer.provide(AuthenticationLayer))

const ApiRoutes = HttpApiBuilder.layer(SettleApi).pipe(Layer.provide([SystemHandlers, MeHandlers]))

const AuthRoutes = HttpRouter.use(
  Effect.fn(function* (router) {
    const auth = yield* Auth
    yield* router.add("*", "/api/auth/*", HttpEffect.fromWebHandler(auth.handler))
  }),
)

export const Routes = Layer.mergeAll(ApiRoutes, AuthRoutes)
