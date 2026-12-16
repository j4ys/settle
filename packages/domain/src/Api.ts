import { Context, Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiMiddleware } from "effect/http-api"
import { Me } from "./User.ts"

export class CurrentUser extends Context.Service<CurrentUser, Me>()("@settle/domain/CurrentUser") {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  {},
  { httpApiStatus: 401 },
) {}

/** Requires a signed-in user. The browser sends the session cookie by itself. */
export class Authentication extends HttpApiMiddleware.Service<
  Authentication,
  { provides: CurrentUser; requires: never }
>()("@settle/domain/Authentication", { error: Unauthorized }) {}

export class SystemApi extends HttpApiGroup.make("system").add(
  HttpApiEndpoint.get("health", "/health"),
) {}

export class MeApi extends HttpApiGroup.make("me")
  .add(HttpApiEndpoint.get("get", "/me", { success: Me }))
  .middleware(Authentication) {}

export class SettleApi extends HttpApi.make("settle").add(SystemApi).add(MeApi).prefix("/api") {}
