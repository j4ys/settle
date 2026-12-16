import { Schema } from "effect"
import { Balance, Currency } from "./Money.ts"
import { Person, Relationship, UserId } from "./User.ts"

export const GroupId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("GroupId"))
export type GroupId = typeof GroupId.Type

export const GroupName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(100),
)

/** Just enough to show a group's name and link to it. */
export class GroupRef extends Schema.Class<GroupRef>("@settle/domain/GroupRef")({
  id: GroupId,
  name: GroupName,
}) {}

/** A group as it appears in your list of groups. */
export class GroupSummary extends Schema.Class<GroupSummary>("@settle/domain/GroupSummary")({
  ...GroupRef.fields,
  members: Schema.Array(Person),
  /** What the group as a whole owes you. Empty when you are settled up. */
  balances: Schema.Array(Balance),
  hasExpenses: Schema.Boolean,
}) {}

/** One member owes another. There is at most one per pair and currency. */
export class Debt extends Schema.Class<Debt>("@settle/domain/Debt")({
  debtor: UserId,
  creditor: UserId,
  currency: Currency,
  /** Always more than zero. */
  amount: Schema.Int,
}) {}

export class GroupMember extends Schema.Class<GroupMember>("@settle/domain/GroupMember")({
  person: Person,
  /** Members of a group are not always friends with each other. */
  relationship: Relationship,
}) {}

export class GroupDetail extends Schema.Class<GroupDetail>("@settle/domain/GroupDetail")({
  ...GroupRef.fields,
  members: Schema.Array(GroupMember),
  balances: Schema.Array(Balance),
  /** Everyone's debts, including those between other members. */
  debts: Schema.Array(Debt),
  /** Everything the group has spent, per currency. Payments do not count. */
  totals: Schema.Array(Balance),
  hasExpenses: Schema.Boolean,
}) {}

/** The group does not exist, or you are not a member. */
export class GroupNotFound extends Schema.TaggedError<GroupNotFound>()(
  "GroupNotFound",
  {},
  { httpApiStatus: 404 },
) {}

/**
 * The change would affect someone who has left the group. They left settled up,
 * and must not end up owing money in a group they can no longer see.
 */
export class MemberLeft extends Schema.TaggedError<MemberLeft>()(
  "MemberLeft",
  { userId: UserId },
  { httpApiStatus: 409 },
) {}
