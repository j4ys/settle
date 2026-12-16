import { SettleApi } from "@settle/domain"
import { queryOptions } from "@tanstack/react-query"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"

/** A client for our API, typed from the same definition the server implements. */
const client = Effect.runSync(
  HttpApiClient.make(SettleApi, { baseUrl: window.location.origin }).pipe(
    Effect.provide(FetchHttpClient.layer),
  ),
)

/** The signed-in user, or `null` when nobody is signed in. */
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: ({ signal }) =>
    Effect.runPromise(
      client.me.get().pipe(Effect.catchTag("Unauthorized", () => Effect.succeed(null))),
      { signal },
    ),
  staleTime: 60_000,
})
