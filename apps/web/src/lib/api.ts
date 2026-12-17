import {
  type ExpenseId,
  type FriendCode,
  type GroupId,
  type HistoryEntryId,
  type HistoryPage,
  type InviteToken,
  SettleApi,
  type SettlementId,
  type UserId,
} from "@settle/domain"
import { infiniteQueryOptions, queryOptions, useSuspenseQuery } from "@tanstack/react-query"
import { notFound } from "@tanstack/react-router"
import { Effect, Option, Schema } from "effect"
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

/** A friend or a fellow group member, or `null` when you have no connection. */
export const personQuery = (userId: UserId) =>
  queryOptions({
    queryKey: ["person", userId],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.people
          .get({ params: { userId } })
          .pipe(Effect.catchTag("PersonNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

export const groupsQuery = queryOptions({
  queryKey: ["groups"],
  queryFn: ({ signal }) => Effect.runPromise(api.groups.list(), { signal }),
})

/** `null` when the group does not exist or you are not in it. */
export const groupQuery = (id: GroupId) =>
  queryOptions({
    queryKey: ["group", id],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.groups
          .get({ params: { id } })
          .pipe(Effect.catchTag("GroupNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

export const groupRecapQuery = (id: GroupId) =>
  queryOptions({
    queryKey: ["recap", id],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.groups.recap({ params: { id } }).pipe(
          Effect.catchTags({
            GroupNotFound: () => Effect.succeed(null),
            NothingToRecap: () => Effect.succeed(null),
          }),
        ),
        { signal },
      ),
  })

/** `today` is the date where the user is. */
export const dashboardQuery = (today: string) =>
  queryOptions({
    queryKey: ["dashboard", today],
    queryFn: ({ signal }) =>
      Effect.runPromise(api.insights.dashboard({ query: { today } }), { signal }),
  })

/** Your share of every expense in a month, such as `2026-12`. */
export const spendingQuery = (month: string) =>
  queryOptions({
    queryKey: ["spending", month],
    queryFn: ({ signal }) =>
      Effect.runPromise(api.insights.spending({ params: { month } }), { signal }),
  })

/** The categories you picked before, which the next guess learns from. */
export const categoryPicksQuery = queryOptions({
  queryKey: ["categoryPicks"],
  queryFn: ({ signal }) => Effect.runPromise(api.expenses.categoryPicks(), { signal }),
})

export const expenseQuery = (id: ExpenseId) =>
  queryOptions({
    queryKey: ["expense", id],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.expenses
          .get({ params: { id } })
          .pipe(Effect.catchTag("ExpenseNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

export const settlementQuery = (id: SettlementId) =>
  queryOptions({
    queryKey: ["settlement", id],
    queryFn: ({ signal }) =>
      Effect.runPromise(
        api.settlements
          .get({ params: { id } })
          .pipe(Effect.catchTag("SettlementNotFound", () => Effect.succeed(null))),
        { signal },
      ),
  })

const historyOptions = (
  queryKey: ReadonlyArray<string>,
  fetchPage: (query: { readonly before?: HistoryEntryId }) => Effect.Effect<HistoryPage, unknown>,
) =>
  infiniteQueryOptions({
    queryKey: ["history", ...queryKey],
    queryFn: ({ pageParam, signal }) =>
      Effect.runPromise(fetchPage(pageParam === undefined ? {} : { before: pageParam }), {
        signal,
      }),
    initialPageParam: undefined as HistoryEntryId | undefined,
    getNextPageParam: ({ entries, hasMore }) => {
      const last = hasMore ? entries.at(-1) : undefined
      return last?.type === "expense" ? last.expense.id : last?.payment.id
    },
  })

export type HistoryQuery = ReturnType<typeof historyOptions>

export const personHistoryQuery = (userId: UserId) =>
  historyOptions(["person", userId], (query) => api.people.history({ params: { userId }, query }))

export const groupHistoryQuery = (id: GroupId) =>
  historyOptions(["group", id], (query) => api.groups.history({ params: { id }, query }))

/** Reads an id from the address. Anything else is a page that does not exist. */
export const idFrom = <S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
  text: string,
): S["Type"] => {
  const id = Option.getOrNull(Schema.decodeUnknownOption(schema)(text))
  if (id === null) throw notFound()
  return id
}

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
  ExpenseChanged: "This expense was changed since you opened it.",
  ExpenseNotFound: "That expense is no longer there.",
  FriendRequestNotFound: "That request is no longer there.",
  GroupNotFound: "You are not in that group.",
  HttpClientError: "Could not reach Settle. Check your connection and try again.",
  InviteNotFound: "That invite no longer works.",
  MemberLeft: "Someone in this has left the group, so it can no longer be changed.",
  MoreThanOwed: "The balance has changed. Check the new amount.",
  NotAParticipant: "Someone in this expense is no longer in the group.",
  NotExpenseCreator: "Only the person who added this expense can change it.",
  NotFriends: "You need to be friends for that.",
  NotSettledUp: "Settle up first.",
  PersonNotFound: "That person could not be found.",
  SettlementNotFound: "That payment is no longer there.",
  TooManyRequests: "Too many tries. Wait a minute and try again.",
  Unauthorized: "Your session has ended. Please sign in again.",
}

export const tagOf = (error: unknown): string =>
  typeof error === "object" && error !== null && "_tag" in error ? String(error._tag) : ""

export const errorMessage = (error: unknown): string =>
  messages[tagOf(error)] ?? "Something went wrong. Please try again."
