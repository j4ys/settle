import { Context, Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiMiddleware } from "effect/http-api"
import { CategoryPick } from "./Categories.ts"
import {
  Expense,
  ExpenseChanged,
  ExpenseId,
  ExpenseInput,
  ExpenseNotFound,
  ExpensePlace,
  NotAParticipant,
  NotExpenseCreator,
} from "./Expenses.ts"
import { FriendCode } from "./FriendCode.ts"
import {
  AlreadyFriends,
  CannotAddYourself,
  FriendRequestId,
  FriendRequestNotFound,
  FriendsOverview,
  LookupResult,
  NotFriends,
  NotSettledUp,
  PersonDetail,
  PersonNotFound,
  SendRequestInput,
  SendRequestResult,
} from "./Friends.ts"
import {
  GroupDetail,
  GroupId,
  GroupName,
  GroupNotFound,
  GroupSummary,
  MemberLeft,
} from "./Groups.ts"
import { HistoryEntryId, HistoryPage } from "./History.ts"
import { Dashboard, GroupRecap, NothingToRecap, SpendingItem } from "./Insights.ts"
import {
  CreatedInvite,
  Invite,
  InviteId,
  InviteNotFound,
  InvitePreview,
  InviteToken,
} from "./Invites.ts"
import { CalendarDate, IdTaken, Month } from "./Schemas.ts"
import {
  MoreThanOwed,
  Settlement,
  SettlementId,
  SettlementInput,
  SettlementNotFound,
} from "./Settlements.ts"
import { SplitDoesNotAddUp } from "./Split.ts"
import { Me, UserId } from "./User.ts"

export class CurrentUser extends Context.Service<CurrentUser, Me>()("@settle/domain/CurrentUser") {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  "Unauthorized",
  {},
  { httpApiStatus: 401 },
) {}

/** The same person tried something too often. It works again within a minute. */
export class TooManyRequests extends Schema.TaggedError<TooManyRequests>()(
  "TooManyRequests",
  {},
  { httpApiStatus: 429 },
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
    HttpApiEndpoint.get("lookup", "/friend-codes/:friendCode", {
      params: { friendCode: FriendCode },
      success: LookupResult,
      error: [PersonNotFound, TooManyRequests],
    }),
    HttpApiEndpoint.post("sendRequest", "/friend-requests", {
      payload: SendRequestInput,
      success: SendRequestResult,
      error: [PersonNotFound, CannotAddYourself, AlreadyFriends, TooManyRequests],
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

/** For the next page of a history, pass the id of the last entry. */
const historyQuery = { before: Schema.optional(HistoryEntryId) }

/** Friends, and people who share a group with you. */
export class PeopleApi extends HttpApiGroup.make("people")
  .add(
    HttpApiEndpoint.get("get", "/people/:userId", {
      params: { userId: UserId },
      success: PersonDetail,
      error: PersonNotFound,
    }),
    /** One-to-one expenses, and every payment between you and this person. */
    HttpApiEndpoint.get("history", "/people/:userId/history", {
      params: { userId: UserId },
      query: historyQuery,
      success: HistoryPage,
      error: PersonNotFound,
    }),
  )
  .middleware(Authentication) {}

export class GroupsApi extends HttpApiGroup.make("groups")
  .add(
    HttpApiEndpoint.get("list", "/groups", { success: Schema.Array(GroupSummary) }),
    HttpApiEndpoint.post("create", "/groups", {
      payload: Schema.Struct({
        id: GroupId,
        name: GroupName,
        /** Friends to add. You are always a member. */
        members: Schema.Array(UserId),
      }),
      success: GroupDetail,
      error: [NotFriends, IdTaken],
    }),
    HttpApiEndpoint.get("get", "/groups/:id", {
      params: { id: GroupId },
      success: GroupDetail,
      error: GroupNotFound,
    }),
    HttpApiEndpoint.get("history", "/groups/:id/history", {
      params: { id: GroupId },
      query: historyQuery,
      success: HistoryPage,
      error: GroupNotFound,
    }),
    HttpApiEndpoint.get("recap", "/groups/:id/recap", {
      params: { id: GroupId },
      success: GroupRecap,
      error: [GroupNotFound, NothingToRecap],
    }),
    HttpApiEndpoint.post("addMembers", "/groups/:id/members", {
      params: { id: GroupId },
      payload: Schema.Struct({ members: Schema.NonEmptyArray(UserId) }),
      success: GroupDetail,
      error: [GroupNotFound, NotFriends],
    }),
    /** Removes someone. Pass your own id to leave. */
    HttpApiEndpoint.delete("removeMember", "/groups/:id/members/:userId", {
      params: { id: GroupId, userId: UserId },
      error: [GroupNotFound, PersonNotFound, NotSettledUp],
    }),
  )
  .middleware(Authentication) {}

export class ExpensesApi extends HttpApiGroup.make("expenses")
  .add(
    /** Safe to retry: sending the same id again returns the saved expense. */
    HttpApiEndpoint.post("create", "/expenses", {
      payload: Schema.Struct({ id: ExpenseId, place: ExpensePlace, ...ExpenseInput.fields }),
      success: Expense,
      error: [NotFriends, GroupNotFound, NotAParticipant, SplitDoesNotAddUp, IdTaken],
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
        MemberLeft,
        NotAParticipant,
        SplitDoesNotAddUp,
      ],
    }),
    HttpApiEndpoint.delete("delete", "/expenses/:id", {
      params: { id: ExpenseId },
      error: [ExpenseNotFound, NotExpenseCreator, NotFriends, MemberLeft],
    }),
    /** What you picked yourself so far, newest first. Used to guess the next one. */
    HttpApiEndpoint.get("categoryPicks", "/category-picks", {
      success: Schema.Array(CategoryPick),
    }),
  )
  .middleware(Authentication) {}

export class SettlementsApi extends HttpApiGroup.make("settlements")
  .add(
    /** Safe to retry: sending the same id again returns the saved payment. */
    HttpApiEndpoint.post("create", "/settlements", {
      payload: Schema.Struct({ id: SettlementId, ...SettlementInput.fields }),
      success: Settlement,
      error: [PersonNotFound, NotAParticipant, MoreThanOwed, IdTaken],
    }),
    HttpApiEndpoint.get("get", "/settlements/:id", {
      params: { id: SettlementId },
      success: Settlement,
      error: SettlementNotFound,
    }),
    HttpApiEndpoint.delete("undo", "/settlements/:id", {
      params: { id: SettlementId },
      error: [SettlementNotFound, NotFriends, MemberLeft],
    }),
  )
  .middleware(Authentication) {}

export class InsightsApi extends HttpApiGroup.make("insights")
  .add(
    HttpApiEndpoint.get("dashboard", "/dashboard", {
      /** The date where the user is, which decides what "this month" means. */
      query: { today: CalendarDate },
      success: Dashboard,
    }),
    /** Every expense you had a share in that month, newest first. */
    HttpApiEndpoint.get("spending", "/spending/:month", {
      params: { month: Month },
      success: Schema.Array(SpendingItem),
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
      error: [InviteNotFound, CannotAddYourself, TooManyRequests],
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
  .add(PeopleApi)
  .add(GroupsApi)
  .add(ExpensesApi)
  .add(SettlementsApi)
  .add(InsightsApi)
  .add(InvitesApi)
  .add(InvitePreviewApi)
  .prefix("/api") {}
