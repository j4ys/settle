import { Context, Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiMiddleware } from "effect/http-api"
import { FriendCode } from "./FriendCode.ts"
import {
  AlreadyFriends,
  CannotAddYourself,
  FriendRequestId,
  FriendRequestNotFound,
  FriendsOverview,
  LookupResult,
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
  .add(InvitesApi)
  .add(InvitePreviewApi)
  .prefix("/api") {}
