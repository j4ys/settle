import { Schema } from "effect"
import { Category } from "./Categories.ts"
import { GroupId, GroupRef } from "./Groups.ts"
import { Amount, Currency } from "./Money.ts"
import { CalendarDate } from "./Schemas.ts"
import { ExpenseShare, Split } from "./Split.ts"
import { Person, UserId } from "./User.ts"

export const ExpenseId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("ExpenseId"))
export type ExpenseId = typeof ExpenseId.Type

const details = {
  description: Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(200),
  ),
  amount: Amount,
  currency: Currency,
  paidBy: UserId,
  spentOn: CalendarDate,
  category: Category,
  /** Someone chose the category. Otherwise it is a guess from the description. */
  categoryPicked: Schema.Boolean,
}

/** What someone fills in when adding or editing an expense. */
export const ExpenseInput = Schema.Struct({ ...details, split: Split })
export type ExpenseInput = typeof ExpenseInput.Type

/** Where an expense belongs. This never changes after it is added. */
export const ExpensePlace = Schema.Union([
  Schema.Struct({ type: Schema.Literal("friend"), friendId: UserId }),
  Schema.Struct({ type: Schema.Literal("group"), groupId: GroupId }),
])
export type ExpensePlace = typeof ExpensePlace.Type

export class Expense extends Schema.Class<Expense>("@settle/domain/Expense")({
  id: ExpenseId,
  ...details,
  /** `null` for one-to-one. */
  group: Schema.NullOr(GroupRef),
  splitMethod: Schema.Literals(["equal", "percentage", "custom"]),
  shares: Schema.Array(ExpenseShare),
  /** The payer, everyone with a share, and everyone who was left out. */
  people: Schema.Array(Person),
  /** People above who are no longer in the group. Their expenses cannot be changed. */
  leftGroup: Schema.Array(UserId),
  /** The only person who may edit or delete it. */
  createdBy: UserId,
  /** Goes up with each edit. Send it back when editing. */
  version: Schema.Int,
}) {}

/** The expense does not exist, was deleted, or is none of your business. */
export class ExpenseNotFound extends Schema.TaggedError<ExpenseNotFound>()(
  "ExpenseNotFound",
  {},
  { httpApiStatus: 404 },
) {}

export class NotExpenseCreator extends Schema.TaggedError<NotExpenseCreator>()(
  "NotExpenseCreator",
  {},
  { httpApiStatus: 403 },
) {}

/** Someone saved a newer version after you opened the expense. */
export class ExpenseChanged extends Schema.TaggedError<ExpenseChanged>()(
  "ExpenseChanged",
  {},
  { httpApiStatus: 409 },
) {}

/** The payer, or someone in the split, has nothing to do with this expense. */
export class NotAParticipant extends Schema.TaggedError<NotAParticipant>()(
  "NotAParticipant",
  { userId: UserId },
  { httpApiStatus: 422 },
) {}
