import { Schema } from "effect"
import { FriendCode } from "./FriendCode.ts"
import { GroupRef } from "./Groups.ts"
import { Balance } from "./Money.ts"
import { Person, Relationship, UserId } from "./User.ts"

export const FriendRequestId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("FriendRequestId"),
)
export type FriendRequestId = typeof FriendRequestId.Type

/** A request nobody has answered yet. */
export class FriendRequest extends Schema.Class<FriendRequest>("@settle/domain/FriendRequest")({
  id: FriendRequestId,
  /** The other person: the sender of an incoming request, or the recipient of an outgoing one. */
  person: Person,
}) {}

export class Friend extends Schema.Class<Friend>("@settle/domain/Friend")({
  person: Person,
  /** One per currency that is not settled. Empty when everything is settled. */
  balances: Schema.Array(Balance),
  /** Tells "settled up" apart from "no expenses yet". */
  hasExpenses: Schema.Boolean,
}) {}

/** Everything between you and one person. They are a friend, or share a group with you. */
export class PersonDetail extends Schema.Class<PersonDetail>("@settle/domain/PersonDetail")({
  ...Friend.fields,
  relationship: Relationship,
  /** One-to-one first, if you are friends. Then every group you are both in. */
  places: Schema.Array(
    Schema.Struct({
      /** `null` for one-to-one. */
      group: Schema.NullOr(GroupRef),
      balances: Schema.Array(Balance),
    }),
  ),
}) {}

/** By friend code, or by id for someone in one of your groups. */
export const SendRequestInput = Schema.Union([
  Schema.Struct({ friendCode: FriendCode }),
  Schema.Struct({ userId: UserId }),
])
export type SendRequestInput = typeof SendRequestInput.Type

export class FriendsOverview extends Schema.Class<FriendsOverview>(
  "@settle/domain/FriendsOverview",
)({
  friends: Schema.Array(Friend),
  incoming: Schema.Array(FriendRequest),
  outgoing: Schema.Array(FriendRequest),
}) {}

export class LookupResult extends Schema.Class<LookupResult>("@settle/domain/LookupResult")({
  person: Person,
  relationship: Relationship,
}) {}

/** `friends` when the other person had already sent a request, which this one accepts. */
export class SendRequestResult extends Schema.Class<SendRequestResult>(
  "@settle/domain/SendRequestResult",
)({
  outcome: Schema.Literals(["requested", "friends"]),
}) {}

export class PersonNotFound extends Schema.TaggedError<PersonNotFound>()(
  "PersonNotFound",
  {},
  { httpApiStatus: 404 },
) {}

export class FriendRequestNotFound extends Schema.TaggedError<FriendRequestNotFound>()(
  "FriendRequestNotFound",
  {},
  { httpApiStatus: 404 },
) {}

export class CannotAddYourself extends Schema.TaggedError<CannotAddYourself>()(
  "CannotAddYourself",
  {},
  { httpApiStatus: 409 },
) {}

export class AlreadyFriends extends Schema.TaggedError<AlreadyFriends>()(
  "AlreadyFriends",
  {},
  { httpApiStatus: 409 },
) {}

/** You can only share one-to-one expenses with a friend. */
export class NotFriends extends Schema.TaggedError<NotFriends>()(
  "NotFriends",
  {},
  { httpApiStatus: 409 },
) {}

/** Someone still owes money, so the friend or member cannot be removed. */
export class NotSettledUp extends Schema.TaggedError<NotSettledUp>()(
  "NotSettledUp",
  {},
  { httpApiStatus: 409 },
) {}
