import { type FriendCode, type InviteToken, SettleApi } from "@settle/domain"
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { HttpApiClient } from "effect/http-api"

/** A client for our API, typed from the same definition the server implements. */
export const api = Effect.runSync(
  HttpApiClient.make(SettleApi, { baseUrl: window.location.origin }).pipe(
    Effect.provide(FetchHttpClient.layer),
  ),
)

/** The signed-in user, or `null` when nobody is signed in. */
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: ({ signal }) =>
    Effect.runPromise(
      api.me.get().pipe(Effect.catchTag("Unauthorized", () => Effect.succeed(null))),
      { signal },
    ),
  staleTime: 60_000,
})

/** The signed-in user. Only for pages inside the `_app` layout. */
export const useMe = () => {
  const { data: me } = useSuspenseQuery(meQuery)
  if (me === null) throw new Error("Nobody is signed in")
  return me
}

export const friendsQuery = queryOptions({
  queryKey: ["friends"],
  queryFn: ({ signal }) => Effect.runPromise(api.friends.overview(), { signal }),
})

export const invitesQuery = queryOptions({
  queryKey: ["invites"],
  queryFn: ({ signal }) => Effect.runPromise(api.invites.list(), { signal }),
})

/** Who a friend code belongs to, or `null` when it belongs to nobody. */
export const lookupQuery = (friendCode: FriendCode) =>
  queryOptions({
    queryKey: ["lookup", friendCode],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.friends
          .lookup({ params: { friendCode } })
          .pipe(Effect.catchTag("PersonNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

/** Who sent an invite, or `null` when the link no longer works. */
export const invitePreviewQuery = (token: InviteToken) =>
  queryOptions({
    queryKey: ["invite", token],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.invitePreview
          .get({ payload: { token } })
          .pipe(Effect.catchTag("InviteNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

const messages: Record<string, string> = {
  AlreadyFriends: "You are already friends.",
  CannotAddYourself: "You cannot add yourself.",
  FriendRequestNotFound: "That request is no longer there.",
  InviteNotFound: "That invite no longer works.",
  NotSettledUp: "Settle up before removing this friend.",
  PersonNotFound: "That person could not be found.",
  Unauthorized: "Your session has ended. Please sign in again.",
}

export const errorMessage = (error: unknown): string => {
  const tag =
    typeof error === "object" && error !== null && "_tag" in error ? String(error._tag) : ""
  return messages[tag] ?? "Something went wrong. Please try again."
}
