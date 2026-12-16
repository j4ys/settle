import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  yield* sql`
    CREATE TABLE settlements (
      id uuid PRIMARY KEY,
      from_user uuid NOT NULL REFERENCES users (id),
      to_user uuid NOT NULL REFERENCES users (id),
      currency text NOT NULL,
      amount bigint NOT NULL CHECK (amount > 0),
      paid_on date NOT NULL,
      created_by uuid NOT NULL REFERENCES users (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      deleted_at timestamptz,
      CHECK (from_user <> to_user),
      CHECK (created_by IN (from_user, to_user))
    )`
  yield* sql`CREATE INDEX settlements_from_user_idx ON settlements (from_user, to_user)`
  yield* sql`CREATE INDEX settlements_to_user_idx ON settlements (to_user, from_user)`

  // Where a payment applies. Negative where the receiver owed the payer.
  yield* sql`
    CREATE TABLE settlement_allocations (
      settlement_id uuid NOT NULL REFERENCES settlements (id),
      group_id uuid REFERENCES groups (id),
      amount bigint NOT NULL CHECK (amount <> 0),
      UNIQUE NULLS NOT DISTINCT (settlement_id, group_id)
    )`
  yield* sql`CREATE INDEX settlement_allocations_group_id_idx ON settlement_allocations (group_id)`

  yield* sql`
    CREATE FUNCTION check_settlement_allocations() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE
      checked_id uuid;
    BEGIN
      IF TG_TABLE_NAME = 'settlements' THEN
        checked_id := NEW.id;
      ELSIF TG_OP = 'DELETE' THEN
        checked_id := OLD.settlement_id;
      ELSE
        checked_id := NEW.settlement_id;
      END IF;

      IF EXISTS (
        SELECT 1 FROM settlements
        WHERE id = checked_id
          AND amount <> (
            SELECT coalesce(sum(amount), 0) FROM settlement_allocations
            WHERE settlement_id = checked_id
          )
      ) THEN
        RAISE EXCEPTION 'Allocations of settlement % do not add up to its amount', checked_id
          USING ERRCODE = 'check_violation';
      END IF;
      RETURN NULL;
    END
    $$`
  yield* sql`
    CREATE CONSTRAINT TRIGGER settlements_allocations_add_up
      AFTER INSERT OR UPDATE OF amount ON settlements
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_settlement_allocations()`
  yield* sql`
    CREATE CONSTRAINT TRIGGER settlement_allocations_add_up
      AFTER INSERT OR UPDATE OR DELETE ON settlement_allocations
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_settlement_allocations()`

  // A payment is a debt in the other direction, so balances stay a plain sum.
  yield* sql`
    CREATE OR REPLACE VIEW debts AS
    SELECT expenses.group_id,
           expense_shares.user_id AS debtor,
           expenses.paid_by AS creditor,
           expenses.currency,
           expense_shares.amount
    FROM expenses
    JOIN expense_shares ON expense_shares.expense_id = expenses.id
    WHERE expenses.deleted_at IS NULL
      AND expense_shares.user_id <> expenses.paid_by
      AND expense_shares.amount > 0
    UNION ALL
    SELECT settlement_allocations.group_id,
           CASE WHEN settlement_allocations.amount > 0 THEN to_user ELSE from_user END,
           CASE WHEN settlement_allocations.amount > 0 THEN from_user ELSE to_user END,
           settlements.currency,
           abs(settlement_allocations.amount)
    FROM settlements
    JOIN settlement_allocations ON settlement_allocations.settlement_id = settlements.id
    WHERE settlements.deleted_at IS NULL`
})
