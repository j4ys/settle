import { guessCategory } from "@settle/domain"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  // The defaults are only for expenses that already exist.
  yield* sql`
    ALTER TABLE expenses
      ADD COLUMN category text NOT NULL DEFAULT 'other' CHECK (
        category IN ('food', 'groceries', 'travel', 'rent', 'bills', 'shopping',
                     'entertainment', 'health', 'other')
      ),
      ADD COLUMN category_picked boolean NOT NULL DEFAULT false`
  yield* sql`
    ALTER TABLE expenses
      ALTER COLUMN category DROP DEFAULT,
      ALTER COLUMN category_picked DROP DEFAULT`

  // The same as before, with the day each debt started or was paid.
  yield* sql`
    CREATE OR REPLACE VIEW debts AS
    SELECT expenses.group_id,
           expense_shares.user_id AS debtor,
           expenses.paid_by AS creditor,
           expenses.currency,
           expense_shares.amount,
           expenses.spent_on AS day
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
           abs(settlement_allocations.amount),
           settlements.paid_on
    FROM settlements
    JOIN settlement_allocations ON settlement_allocations.settlement_id = settlements.id
    WHERE settlements.deleted_at IS NULL`

  const rows = yield* sql<{ description: string }>`SELECT DISTINCT description FROM expenses`
  for (const { description } of rows) {
    yield* sql`
      UPDATE expenses SET category = ${guessCategory(description)}
      WHERE description = ${description}`
  }
})
