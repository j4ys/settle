import { Schema } from "effect"
import { FriendCode } from "./FriendCode.ts"

export const UserId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("UserId"))
export type UserId = typeof UserId.Type

/** The signed-in user's own profile. Never use it to describe someone else: it has their email. */
export class Me extends Schema.Class<Me>("@settle/domain/Me")({
  id: UserId,
  name: Schema.String,
  email: Schema.String,
  image: Schema.NullOr(Schema.String),
  friendCode: FriendCode,
}) {}

/** What one user may see about another. */
export class Person extends Schema.Class<Person>("@settle/domain/Person")({
  id: UserId,
  name: Schema.String,
  image: Schema.NullOr(Schema.String),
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
