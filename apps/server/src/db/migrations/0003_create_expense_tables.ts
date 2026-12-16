import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  // `user_a` and `user_b` are the two friends, smaller id first. We store both
  // because one of them may be left out of the split.
  yield* sql`
    CREATE TABLE expenses (
      id uuid PRIMARY KEY,
      user_a uuid NOT NULL REFERENCES users (id),
      user_b uuid NOT NULL REFERENCES users (id),
      description text NOT NULL,
      amount bigint NOT NULL CHECK (amount > 0),
      currency text NOT NULL,
      paid_by uuid NOT NULL REFERENCES users (id),
      split_method text NOT NULL CHECK (split_method IN ('equal', 'percentage', 'custom')),
      spent_on date NOT NULL,
      created_by uuid NOT NULL REFERENCES users (id),
      version integer NOT NULL DEFAULT 1,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      CHECK (user_a < user_b),
      CHECK (paid_by IN (user_a, user_b)),
      CHECK (created_by IN (user_a, user_b))
    )`
  yield* sql`
    CREATE INDEX expenses_history_idx
      ON expenses (user_a, user_b, spent_on DESC, created_at DESC, id DESC)
      WHERE deleted_at IS NULL`
  yield* sql`CREATE INDEX expenses_paid_by_idx ON expenses (paid_by)`

  yield* sql`
    CREATE TABLE expense_shares (
      expense_id uuid NOT NULL REFERENCES expenses (id),
      user_id uuid NOT NULL REFERENCES users (id),
      amount bigint NOT NULL CHECK (amount >= 0),
      basis_points integer,
      PRIMARY KEY (expense_id, user_id)
    )`
  yield* sql`CREATE INDEX expense_shares_user_id_idx ON expense_shares (user_id)`

  // A last line of defence: whatever the application does, no transaction can
  // commit an expense whose shares do not add up.
  yield* sql`
    CREATE FUNCTION check_expense_shares() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
      checked_id uuid;
    BEGIN
      IF TG_TABLE_NAME = 'expenses' THEN
        checked_id := NEW.id;
      ELSIF TG_OP = 'DELETE' THEN
        checked_id := OLD.expense_id;
      ELSE
        checked_id := NEW.expense_id;
      END IF;

      IF EXISTS (
        SELECT 1 FROM expenses
        WHERE id = checked_id
          AND amount <> (
            SELECT coalesce(sum(amount), 0) FROM expense_shares WHERE expense_id = checked_id
          )
      ) THEN
        RAISE EXCEPTION 'Shares of expense % do not add up to its amount', checked_id
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NULL;
    END
    $$`
  yield* sql`
    CREATE CONSTRAINT TRIGGER expenses_shares_add_up
      AFTER INSERT OR UPDATE OF amount ON expenses
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_expense_shares()`
  yield* sql`
    CREATE CONSTRAINT TRIGGER expense_shares_add_up
      AFTER INSERT OR UPDATE OR DELETE ON expense_shares
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_expense_shares()`

  // Who owes whom because of each expense. Every balance is a sum over this.
  yield* sql`
    CREATE VIEW debts AS
    SELECT expense_shares.user_id AS debtor,
           expenses.paid_by AS creditor,
           expenses.currency,
           expense_shares.amount
    FROM expenses
    JOIN expense_shares ON expense_shares.expense_id = expenses.id
    WHERE expenses.deleted_at IS NULL
      AND expense_shares.user_id <> expenses.paid_by
      AND expense_shares.amount > 0`
})
