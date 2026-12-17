import { CurrentUser, SettleApi } from "@settle/domain"
import { Effect, Layer } from "effect"
import { HttpEffect, HttpRouter } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { Auth } from "../auth/Auth.ts"
import { Expenses } from "../expenses/Expenses.ts"
import { Friends } from "../friends/Friends.ts"
import { Groups } from "../groups/Groups.ts"
import { History } from "../history/History.ts"
import { Insights } from "../insights/Insights.ts"
import { Invites } from "../invites/Invites.ts"
import { Settlements } from "../settlements/Settlements.ts"
import { AuthenticationLayer } from "./Authentication.ts"
import { Limits } from "./Limits.ts"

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
    const limits = yield* Limits
    return handlers.handleAll({
      overview: () => Effect.flatMap(CurrentUser, (me) => friends.overview(me.id)),
      remove: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.remove(me.id, params.userId)),
      lookup: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(limits.friendCode(me), friends.lookup(me.id, params.friendCode)),
        ),
      sendRequest: ({ payload }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(limits.friendCode(me), friends.sendRequest(me.id, payload)),
        ),
      acceptRequest: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.acceptRequest(me.id, params.id)),
      deleteRequest: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => friends.deleteRequest(me.id, params.id)),
    })
  }),
)

const PeopleHandlers = HttpApiBuilder.group(
  SettleApi,
  "people",
  Effect.fn(function* (handlers) {
    const friends = yield* Friends
    const history = yield* History
    return handlers.handleAll({
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => friends.get(me.id, params.userId)),
      history: ({ params, query }) =>
        Effect.flatMap(CurrentUser, (me) => history.withPerson(me.id, params.userId, query.before)),
    })
  }),
)

const GroupsHandlers = HttpApiBuilder.group(
  SettleApi,
  "groups",
  Effect.fn(function* (handlers) {
    const groups = yield* Groups
    const history = yield* History
    const insights = yield* Insights
    return handlers.handleAll({
      list: () => Effect.flatMap(CurrentUser, (me) => groups.list(me.id)),
      create: ({ payload }) => Effect.flatMap(CurrentUser, (me) => groups.create(me.id, payload)),
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => groups.get(me.id, params.id)),
      history: ({ params, query }) =>
        Effect.flatMap(CurrentUser, (me) => history.ofGroup(me.id, params.id, query.before)),
      recap: ({ params }) => Effect.flatMap(CurrentUser, (me) => insights.recap(me.id, params.id)),
      addMembers: ({ params, payload }) =>
        Effect.flatMap(CurrentUser, (me) => groups.addMembers(me.id, params.id, payload.members)),
      removeMember: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => groups.removeMember(me.id, params.id, params.userId)),
    })
  }),
)

const SettlementsHandlers = HttpApiBuilder.group(
  SettleApi,
  "settlements",
  Effect.fn(function* (handlers) {
    const settlements = yield* Settlements
    return handlers.handleAll({
      create: ({ payload: { id, ...input } }) =>
        Effect.flatMap(CurrentUser, (me) => settlements.create(me.id, { id, input })),
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => settlements.get(me.id, params.id)),
      undo: ({ params }) => Effect.flatMap(CurrentUser, (me) => settlements.undo(me.id, params.id)),
    })
  }),
)

const ExpensesHandlers = HttpApiBuilder.group(
  SettleApi,
  "expenses",
  Effect.fn(function* (handlers) {
    const expenses = yield* Expenses
    return handlers.handleAll({
      create: ({ payload: { id, place, ...input } }) =>
        Effect.flatMap(CurrentUser, (me) => expenses.create(me.id, { id, place, input })),
      get: ({ params }) => Effect.flatMap(CurrentUser, (me) => expenses.get(me.id, params.id)),
      update: ({ params, payload: { version, ...input } }) =>
        Effect.flatMap(CurrentUser, (me) =>
          expenses.update(me.id, { id: params.id, version, input }),
        ),
      delete: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => expenses.remove(me.id, params.id)),
      categoryPicks: () => Effect.flatMap(CurrentUser, (me) => expenses.categoryPicks(me.id)),
    })
  }),
)

const InsightsHandlers = HttpApiBuilder.group(
  SettleApi,
  "insights",
  Effect.fn(function* (handlers) {
    const insights = yield* Insights
    return handlers.handleAll({
      dashboard: ({ query }) =>
        Effect.flatMap(CurrentUser, (me) => insights.dashboard(me.id, query.today)),
      spending: ({ params }) =>
        Effect.flatMap(CurrentUser, (me) => insights.itemsOf(me.id, params.month)),
    })
  }),
)

const InvitesHandlers = HttpApiBuilder.group(
  SettleApi,
  "invites",
  Effect.fn(function* (handlers) {
    const invites = yield* Invites
    const limits = yield* Limits
    return handlers.handleAll({
      list: () => Effect.flatMap(CurrentUser, (me) => invites.list(me.id)),
      create: () => Effect.flatMap(CurrentUser, (me) => invites.create(me.id)),
      revoke: ({ params }) => Effect.flatMap(CurrentUser, (me) => invites.revoke(me.id, params.id)),
      accept: ({ payload }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(limits.invite(me), invites.accept(me, payload.token)),
        ),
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
    PeopleHandlers,
    GroupsHandlers,
    ExpensesHandlers,
    SettlementsHandlers,
    InsightsHandlers,
    InvitesHandlers,
    InvitePreviewHandlers,
  ]),
  Layer.provide([AuthenticationLayer, Limits.layer]),
)

const AuthRoutes = HttpRouter.use(
  Effect.fn(function* (router) {
    const auth = yield* Auth
    yield* router.add("*", "/api/auth/*", HttpEffect.fromWebHandler(auth.handler))
  }),
)

export const Routes = Layer.mergeAll(ApiRoutes, AuthRoutes)
