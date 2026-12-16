import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  yield* sql`
    CREATE TABLE groups (
      id uuid PRIMARY KEY,
      name text NOT NULL,
      created_by uuid NOT NULL REFERENCES users (id),
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  // The row stays after someone leaves, so old expenses can still show them.
  yield* sql`
    CREATE TABLE group_members (
      group_id uuid NOT NULL REFERENCES groups (id),
      user_id uuid NOT NULL REFERENCES users (id),
      joined_at timestamptz NOT NULL DEFAULT now(),
      left_at timestamptz,
      PRIMARY KEY (group_id, user_id)
    )`
  yield* sql`CREATE INDEX group_members_user_id_idx ON group_members (user_id)`

  // An expense belongs either to a group or to two friends.
  yield* sql`ALTER TABLE expenses ADD COLUMN group_id uuid REFERENCES groups (id)`
  yield* sql`ALTER TABLE expenses ALTER COLUMN user_a DROP NOT NULL`
  yield* sql`ALTER TABLE expenses ALTER COLUMN user_b DROP NOT NULL`
  yield* sql`
    ALTER TABLE expenses ADD CONSTRAINT expenses_one_place CHECK (
      num_nonnulls(user_a, user_b) = CASE WHEN group_id IS NULL THEN 2 ELSE 0 END
    )`
  yield* sql`
    CREATE INDEX expenses_group_history_idx
      ON expenses (group_id, spent_on DESC, created_at DESC, id DESC)
      WHERE deleted_at IS NULL`

  yield* sql`DROP VIEW debts`
  yield* sql`
    CREATE VIEW debts AS
    SELECT expenses.group_id,
           expense_shares.user_id AS debtor,
           expenses.paid_by AS creditor,
           expenses.currency,
           expense_shares.amount
    FROM expenses
    JOIN expense_shares ON expense_shares.expense_id = expenses.id
    WHERE expenses.deleted_at IS NULL
      AND expense_shares.user_id <> expenses.paid_by
      AND expense_shares.amount > 0`
})
