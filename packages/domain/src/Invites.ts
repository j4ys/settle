import { Schema } from "effect"
import { Person } from "./User.ts"

export const InviteId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("InviteId"))
export type InviteId = typeof InviteId.Type

/** The secret part of an invite link: 32 random bytes in base64url. */
export const InviteToken = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{43}$/)).pipe(
  Schema.brand("InviteToken"),
)
export type InviteToken = typeof InviteToken.Type

/** An invite that can still be accepted. */
export class Invite extends Schema.Class<Invite>("@settle/domain/Invite")({
  id: InviteId,
  createdAt: Schema.DateTimeUtcFromString,
  expiresAt: Schema.DateTimeUtcFromString,
  /** Someone has signed up with this link but has not accepted the friendship. */
  claimed: Schema.Boolean,
}) {}

export class CreatedInvite extends Schema.Class<CreatedInvite>("@settle/domain/CreatedInvite")({
  invite: Invite,
  /** Returned only once. The server keeps just a hash. */
  token: InviteToken,
}) {}

/** What someone sees when they open an invite link, before signing in. */
export class InvitePreview extends Schema.Class<InvitePreview>("@settle/domain/InvitePreview")({
  inviter: Person,
}) {}

/** The invite does not exist, or it has expired, been used, or been revoked. */
export class InviteNotFound extends Schema.TaggedError<InviteNotFound>()(
  "InviteNotFound",
  {},
  { httpApiStatus: 404 },
) {}

/** The error code on the login page when someone signs up without a usable invite. */
export const INVITE_REQUIRED = "invite_required"
