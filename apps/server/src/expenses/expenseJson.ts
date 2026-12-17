import type { UserId } from "@settle/domain"
import type { SqlClient } from "effect/sql"

/** Limits a query on `expenses` to what `me` may see. */
export const visibleTo = (sql: SqlClient.SqlClient, me: UserId) => sql`(
  ${me} IN (expenses.user_a, expenses.user_b)
  OR EXISTS (
    SELECT 1 FROM group_members
    WHERE group_members.group_id = expenses.group_id
      AND group_members.user_id = ${me}
      AND group_members.left_at IS NULL
  )
)`

/** One JSON object in the shape of `Expense`. Use it in a query on `expenses`. */
export const expenseJson = (sql: SqlClient.SqlClient) => sql`
  json_build_object(
    'id', expenses.id,
    'description', expenses.description,
    'amount', expenses.amount,
    'currency', expenses.currency,
    'paidBy', expenses.paid_by,
    'spentOn', expenses.spent_on,
    'category', expenses.category,
    'categoryPicked', expenses.category_picked,
    'splitMethod', expenses.split_method,
    'createdBy', expenses.created_by,
    'version', expenses.version,
    'group', (
      SELECT json_build_object('id', groups.id, 'name', groups.name)
      FROM groups WHERE groups.id = expenses.group_id
    ),
    'shares', (
      SELECT json_agg(
        json_build_object(
          'userId', expense_shares.user_id,
          'amount', expense_shares.amount,
          'basisPoints', expense_shares.basis_points
        ) ORDER BY lower(users.name), users.id
      )
      FROM expense_shares JOIN users ON users.id = expense_shares.user_id
      WHERE expense_shares.expense_id = expenses.id
    ),
    'people', (
      SELECT json_agg(
        json_build_object('id', users.id, 'name', users.name)
        ORDER BY lower(users.name), users.id
      )
      FROM users
      WHERE users.id IN (expenses.user_a, expenses.user_b, expenses.paid_by)
        OR EXISTS (
          SELECT 1 FROM expense_shares
          WHERE expense_shares.expense_id = expenses.id AND expense_shares.user_id = users.id
        )
        -- Someone who joined later was not left out.
        OR EXISTS (
          SELECT 1 FROM group_members
          WHERE group_members.group_id = expenses.group_id
            AND group_members.user_id = users.id
            AND group_members.left_at IS NULL
            AND group_members.joined_at <= expenses.created_at
        )
    ),
    'leftGroup', (
      SELECT coalesce(json_agg(group_members.user_id), '[]'::json)
      FROM group_members
      WHERE group_members.group_id = expenses.group_id
        AND group_members.left_at IS NOT NULL
        AND (
          group_members.user_id = expenses.paid_by
          OR EXISTS (
            SELECT 1 FROM expense_shares
            WHERE expense_shares.expense_id = expenses.id
              AND expense_shares.user_id = group_members.user_id
          )
        )
    )
  )`
