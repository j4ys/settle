import createAuthTables from "./0001_create_auth_tables.ts"
import createFriendTables from "./0002_create_friend_tables.ts"
import createExpenseTables from "./0003_create_expense_tables.ts"
import createGroupTables from "./0004_create_group_tables.ts"
import createSettlementTables from "./0005_create_settlement_tables.ts"
import addCategories from "./0006_add_categories.ts"

/** Runs in order of the number prefix. Never edit a migration that has been deployed. */
export const migrations = {
  "0001_create_auth_tables": createAuthTables,
  "0002_create_friend_tables": createFriendTables,
  "0003_create_expense_tables": createExpenseTables,
  "0004_create_group_tables": createGroupTables,
  "0005_create_settlement_tables": createSettlementTables,
  "0006_add_categories": addCategories,
}
