import { Schema } from "effect"
import { Person } from "./User.ts"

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

export class FriendsOverview extends Schema.Class<FriendsOverview>(
  "@settle/domain/FriendsOverview",
)({
  friends: Schema.Array(Person),
  incoming: Schema.Array(FriendRequest),
  outgoing: Schema.Array(FriendRequest),
}) {}

/** How the signed-in user is connected to someone they looked up. */
export const Relationship = Schema.Literals([
  "none",
  "self",
  "friends",
  "requestReceived",
  "requestSent",
])
export type Relationship = typeof Relationship.Type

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
