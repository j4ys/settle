import { Context, Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiMiddleware } from "effect/http-api"
import {
  Expense,
  ExpenseChanged,
  ExpenseId,
  ExpenseIdTaken,
  ExpenseInput,
  ExpenseNotFound,
  ExpensePage,
  NotAParticipant,
  NotExpenseCreator,
} from "./Expenses.ts"
import { FriendCode } from "./FriendCode.ts"
import {
  AlreadyFriends,
  CannotAddYourself,
  Friend,
  FriendRequestId,
  FriendRequestNotFound,
  FriendsOverview,
  LookupResult,
  NotFriends,
  NotSettledUp,
  PersonNotFound,
  SendRequestResult,
} from "./Friends.ts"
import {
  CreatedInvite,
  Invite,
  InviteId,
  InviteNotFound,
  InvitePreview,
  InviteToken,
} from "./Invites.ts"
import { SplitDoesNotAddUp } from "./Split.ts"
import { Me, UserId } from "./User.ts"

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
  .add(
    HttpApiEndpoint.get("get", "/me", { success: Me }),
    HttpApiEndpoint.post("replaceFriendCode", "/me/friend-code", {
      success: Schema.Struct({ friendCode: FriendCode }),
    }),
  )
  .middleware(Authentication) {}

export class FriendsApi extends HttpApiGroup.make("friends")
  .add(
    HttpApiEndpoint.get("overview", "/friends", { success: FriendsOverview }),
    HttpApiEndpoint.delete("remove", "/friends/:userId", {
      params: { userId: UserId },
      error: [PersonNotFound, NotSettledUp],
    }),
    HttpApiEndpoint.get("get", "/friends/:userId", {
      params: { userId: UserId },
      success: Friend,
      error: PersonNotFound,
    }),
    /** One-to-one expenses. For the next page, pass the last id as `before`. */
    HttpApiEndpoint.get("expenses", "/friends/:userId/expenses", {
      params: { userId: UserId },
      query: { before: Schema.optional(ExpenseId) },
      success: ExpensePage,
      error: PersonNotFound,
    }),
    HttpApiEndpoint.get("lookup", "/people/:friendCode", {
      params: { friendCode: FriendCode },
      success: LookupResult,
      error: PersonNotFound,
    }),
    HttpApiEndpoint.post("sendRequest", "/friend-requests", {
      payload: Schema.Struct({ friendCode: FriendCode }),
      success: SendRequestResult,
      error: [PersonNotFound, CannotAddYourself, AlreadyFriends],
    }),
    HttpApiEndpoint.post("acceptRequest", "/friend-requests/:id/accept", {
      params: { id: FriendRequestId },
      error: FriendRequestNotFound,
    }),
    /** Declines an incoming request, or cancels an outgoing one. */
    HttpApiEndpoint.delete("deleteRequest", "/friend-requests/:id", {
      params: { id: FriendRequestId },
      error: FriendRequestNotFound,
    }),
  )
  .middleware(Authentication) {}

export class ExpensesApi extends HttpApiGroup.make("expenses")
  .add(
    /** Safe to retry: sending the same id again returns the saved expense. */
    HttpApiEndpoint.post("create", "/expenses", {
      payload: Schema.Struct({ id: ExpenseId, friendId: UserId, ...ExpenseInput.fields }),
      success: Expense,
      error: [NotFriends, NotAParticipant, SplitDoesNotAddUp, ExpenseIdTaken],
    }),
    HttpApiEndpoint.get("get", "/expenses/:id", {
      params: { id: ExpenseId },
      success: Expense,
      error: ExpenseNotFound,
    }),
    HttpApiEndpoint.put("update", "/expenses/:id", {
      params: { id: ExpenseId },
      payload: Schema.Struct({ version: Schema.Int, ...ExpenseInput.fields }),
      success: Expense,
      error: [
        ExpenseNotFound,
        NotExpenseCreator,
        ExpenseChanged,
        NotFriends,
        NotAParticipant,
        SplitDoesNotAddUp,
      ],
    }),
    HttpApiEndpoint.delete("delete", "/expenses/:id", {
      params: { id: ExpenseId },
      error: [ExpenseNotFound, NotExpenseCreator, NotFriends],
    }),
  )
  .middleware(Authentication) {}

export class InvitesApi extends HttpApiGroup.make("invites")
  .add(
    HttpApiEndpoint.get("list", "/invites", { success: Schema.Array(Invite) }),
    HttpApiEndpoint.post("create", "/invites", { success: CreatedInvite }),
    HttpApiEndpoint.delete("revoke", "/invites/:id", {
      params: { id: InviteId },
      error: InviteNotFound,
    }),
    HttpApiEndpoint.post("accept", "/invites/accept", {
      payload: Schema.Struct({ token: InviteToken }),
      error: [InviteNotFound, CannotAddYourself],
    }),
  )
  .middleware(Authentication) {}

/** Open to people who have not signed up yet. */
export class InvitePreviewApi extends HttpApiGroup.make("invitePreview").add(
  HttpApiEndpoint.post("get", "/invites/preview", {
    payload: Schema.Struct({ token: InviteToken }),
    success: InvitePreview,
    error: InviteNotFound,
  }),
) {}

export class SettleApi extends HttpApi.make("settle")
  .add(SystemApi)
  .add(MeApi)
  .add(FriendsApi)
  .add(ExpensesApi)
  .add(InvitesApi)
  .add(InvitePreviewApi)
  .prefix("/api") {}
