import { CurrentUser, SettleApi } from "@settle/domain"
import { Effect, Layer } from "effect"
import { HttpEffect, HttpRouter } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { Auth } from "../auth/Auth.ts"
import { Expenses } from "../expenses/Expenses.ts"
import { Friends } from "../friends/Friends.ts"
import { Invites } from "../invites/Invites.ts"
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
    const friends = yield* Friends
    return handlers.handleAll({
      get: () => CurrentUser,
      replaceFriendCode: Effect.fnUntraced(function* () {
        const me = yield* CurrentUser
        return { friendCode: yield* friends.replaceFriendCode(me.id) }
      }),
    })
  }),
)

const FriendsHandlers = HttpApiBuilder.group(
  SettleApi,
  "friends",
  Effect.fn(function* (handlers) {
    const friends = yield* Friends
    const expenses = yield* Expenses
    return handlers.handleAll({
      overview: () => Effect.flatMap(CurrentUser, (me) => friends.overview(me.id)),
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => friends.get(me.id, params.userId)),
      expenses: ({ params, query }) =>
        Effect.flatMap(CurrentUser, (me) => expenses.listWith(me.id, params.userId, query.before)),
      remove: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.remove(me.id, params.userId)),
      lookup: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.lookup(me.id, params.friendCode)),
      sendRequest: ({ payload }) =>
        Effect.flatMap(CurrentUser, (me) => friends.sendRequest(me.id, payload.friendCode)),
      acceptRequest: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.acceptRequest(me.id, params.id)),
      deleteRequest: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.deleteRequest(me.id, params.id)),
    })
  }),
)

const ExpensesHandlers = HttpApiBuilder.group(
  SettleApi,
  "expenses",
  Effect.fn(function* (handlers) {
    const expenses = yield* Expenses
    return handlers.handleAll({
      create: ({ payload: { id, friendId, ...input } }) =>
        Effect.flatMap(CurrentUser, (me) => expenses.create(me.id, { id, friendId, input })),
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => expenses.get(me.id, params.id)),
      update: ({ params, payload: { version, ...input } }) =>
        Effect.flatMap(CurrentUser, (me) =>
          expenses.update(me.id, { id: params.id, version, input }),
        ),
      delete: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => expenses.remove(me.id, params.id)),
    })
  }),
)

const InvitesHandlers = HttpApiBuilder.group(
  SettleApi,
  "invites",
  Effect.fn(function* (handlers) {
    const invites = yield* Invites
    return handlers.handleAll({
      list: () => Effect.flatMap(CurrentUser, (me) => invites.list(me.id)),
      create: () => Effect.flatMap(CurrentUser, (me) => invites.create(me.id)),
      revoke: ({ params }) => Effect.flatMap(CurrentUser, (me) => invites.revoke(me.id, params.id)),
      accept: ({ payload }) =>
        Effect.flatMap(CurrentUser, (me) => invites.accept(me, payload.token)),
    })
  }),
)

const InvitePreviewHandlers = HttpApiBuilder.group(
  SettleApi,
  "invitePreview",
  Effect.fn(function* (handlers) {
    const invites = yield* Invites
    return handlers.handleAll({
      get: ({ payload }) => invites.preview(payload.token),
    })
  }),
)

const ApiRoutes = HttpApiBuilder.layer(SettleApi).pipe(
  Layer.provide([
    SystemHandlers,
    MeHandlers,
    FriendsHandlers,
    ExpensesHandlers,
    InvitesHandlers,
    InvitePreviewHandlers,
  ]),
  Layer.provide(AuthenticationLayer),
)

const AuthRoutes = HttpRouter.use(
  Effect.fn(function* (router) {
    const auth = yield* Auth
    yield* router.add("*", "/api/auth/*", HttpEffect.fromWebHandler(auth.handler))
  }),
)

export const Routes = Layer.mergeAll(ApiRoutes, AuthRoutes)
