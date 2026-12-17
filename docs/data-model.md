# Data model

## Money

- Amounts are whole numbers of the currency's smallest unit: ₹10.50 is `1050`,
  and ¥500 is `500`. Floating point is never used.
- Every amount is stored with an ISO 4217 currency code.
- Amounts in different currencies are never added together.
- One expense can be at most 100,000,000,000 units, which is a billion rupees,
  euros or dollars. Below that, all the split arithmetic is exact.

## Tables

Ids are UUIDs. Tables also have the usual timestamps.

### Phase 0: accounts

| Table | Main columns |
|---|---|
| `users` | `name`, `email`, `friend_code` (unique), `image` (filled in by Better Auth, not used) |
| `sessions`, `accounts`, `verifications` | Defined by Better Auth |

### Phase 1: friends

| Table | Main columns | Notes |
|---|---|---|
| `friend_requests` | `from_user`, `to_user` | Pending requests only, one per pair in either direction. The row is deleted when the request is accepted, declined or cancelled. |
| `friendships` | `user_a`, `user_b` | One row per pair, with `user_a < user_b`. |
| `invites` | `token_hash`, `inviter_id`, `expires_at`, `claimed_email`, `accepted_by`, `revoked_at` | Works once. `claimed_email` is set when someone signs up with the link, and then only they can accept it. |

If two people send each other requests, the second request accepts the first.

### Phases 2 and 3: groups and expenses

| Table | Main columns | Notes |
|---|---|---|
| `groups` | `name`, `created_by` | |
| `group_members` | `group_id`, `user_id`, `left_at` | Kept after leaving, so history still shows names. |
| `expenses` | `group_id`, or `user_a` and `user_b` (the two friends), `description`, `amount`, `currency`, `paid_by`, `split_method`, `spent_on`, `category`, `category_picked`, `created_by`, `version`, `deleted_at` | An expense belongs to either a group or two friends, and that never changes. |
| `expense_shares` | `expense_id`, `user_id`, `amount`, `basis_points` | One row per included person. `basis_points` is hundredths of a percent, for percentage splits only. |
| `debts` (view) | `group_id`, `debtor`, `creditor`, `currency`, `amount`, `day` | Who owes whom because of each expense or payment, and since which day. Every balance is a sum over it. |

- Excluding someone means they have no share row. There is no "excluded" flag.
- Shares must add up to the expense amount. The split function guarantees it, and
  a database constraint trigger checks it again at commit.
- Once someone leaves a group, expenses they paid for or have a share in cannot be
  changed, and payments with them in that group cannot be undone. Otherwise they
  could owe money in a group they can no longer see.
- `category` is one of nine fixed names. `category_picked` is true when a person
  chose it and false when the app guessed it. The app never replaces a choice.
- `version` stops two people from silently overwriting each other's edits.
- The browser creates the ids of expenses, groups and payments, so a retried
  request cannot add anything twice.

### Phase 4: settlements

| Table | Main columns | Notes |
|---|---|---|
| `settlements` | `from_user`, `to_user`, `amount`, `currency`, `paid_on`, `created_by`, `deleted_at` | One real payment. |
| `settlement_allocations` | `settlement_id`, `group_id` (empty for one-to-one), `amount` | Where the payment applies. Adds up to the settlement amount, which a constraint trigger checks at commit. |

## Splitting an expense

| Method | Input | Check |
|---|---|---|
| Equal | The included people | At least one person |
| Percentage | A percentage each, up to 2 decimals | Total is exactly 100% |
| Custom | An amount each | Total is exactly the expense amount |

Equal and percentage splits can leave a few paise or cents over:

1. Round every share down.
2. Give the leftover units out one at a time, largest lost fraction first.
3. Break ties using an order derived from the expense id.

Step 3 is fixed for any one expense but varies between expenses, so the same
person does not always pay the extra paisa.

Example: ₹100.00 split equally between three people is 3333 + 3333 + 3333, with
1 left over. One person pays ₹33.34 and the others pay ₹33.33.

## Balances

Balances are calculated from expenses and settlements and never stored, so they
cannot drift out of step. If this gets slow, we can add a cache later.

Between two people, for each currency and each context (a group, or one-to-one):

- If A paid, B owes A the amount of B's share.
- If B paid, A owes B the amount of A's share.
- A settlement from A to B reduces what A owes B.

Your balance with a friend is the sum over all contexts. Your balance in a group
is the sum over its members.

## The Home page

Nothing on it is stored either. It is worked out from the same tables on each visit.

- **Your spending** is your own shares, by the month in `spent_on`. It includes
  groups you have left.
- **A balance is open since** the first day from which the same person has owed
  the other. A partial payment does not restart it.
- **Biggest spender** is whoever paid for the most this month, in the currency
  you use most. It needs at least three expenses.
- **Fastest to settle** is who paid soonest after they started to owe, among
  payments between you and someone else.
- **Awards** show last month until this month has any.

## Settling across groups

Suppose you owe Asha ₹500 in "Goa trip", and Asha owes you ₹200 in "Flat". You
owe ₹300 overall. Paying it in full creates one settlement with two allocations:

| Context | Allocation | Balance afterwards |
|---|---|---|
| Goa trip | +₹500 | 0 |
| Flat | −₹200 | 0 |
| **Total** | **₹300** | |

A partial payment creates only positive allocations. It goes to the contexts
where the payer owes money, largest debt first.

Before saving, the server locks the groups involved (in id order) and then the
pair of users, and recalculates the balance. Two simultaneous settlements cannot
pay the same debt twice. Adding or changing an expense, and leaving a group, take
the same locks.
