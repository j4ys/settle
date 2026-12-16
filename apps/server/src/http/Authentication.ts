import { Authentication, CurrentUser, Me, Unauthorized } from "@settle/domain"
import { Effect, Layer, Schema } from "effect"
import { HttpServerRequest } from "effect/http"
import { Auth } from "../auth/Auth.ts"

const decodeMe = Schema.decodeUnknownEffect(Me)

/** Reads the session cookie through Better Auth and provides the `CurrentUser`. */
export const AuthenticationLayer = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const auth = yield* Auth

    return Authentication.of(
      Effect.fn("Authentication")(function* (httpEffect) {
        const request = yield* HttpServerRequest.HttpServerRequest
        const session = yield* Effect.promise(() =>
          auth.api.getSession({ headers: new Headers(request.headers) }),
        )
        if (session === null) {
          return yield* new Unauthorized()
        }
        const { id, name, email, image, friendCode } = session.user
        const me = yield* Effect.orDie(
          decodeMe({ id, name, email, image: image ?? null, friendCode }),
        )
        return yield* Effect.provideService(httpEffect, CurrentUser, me)
      }),
    )
  }),
)
