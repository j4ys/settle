import createAuthTables from "./0001_create_auth_tables.ts"
import createFriendTables from "./0002_create_friend_tables.ts"

/** Runs in order of the number prefix. Never edit a migration that has been deployed. */
export const migrations = {
  "0001_create_auth_tables": createAuthTables,
  "0002_create_friend_tables": createFriendTables,
}
