import { NodeServices } from "@effect/platform-node"
import { ConfigProvider, Effect } from "effect"
import { SqlClient } from "effect/sql"
import pg from "pg"
import { DatabaseLayer } from "../../src/db/Database.ts"
import { inviterId, testEnv } from "./env.ts"

/** Starts each test run with an empty, migrated database. */
export default async function createDatabase() {
  const url = new URL(testEnv.DATABASE_URL)
  const name = url.pathname.slice(1)
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to recreate "${name}": test database names must end in "_test"`)
  }

  url.pathname = "/postgres"
  const client = new pg.Client({ connectionString: url.href })
  await client.connect().catch((cause) => {
    throw new Error("Cannot reach Postgres. Is it running? Try: pnpm db:up", { cause })
  })
  try {
    await client.query(`DROP DATABASE IF EXISTS ${client.escapeIdentifier(name)} WITH (FORCE)`)
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`)
  } finally {
    await client.end()
  }

  // Using the layer runs the migrations. Doing it here, once, stops test files
  // that run in parallel from racing to migrate.
  await Effect.runPromise(
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      yield* sql`
        INSERT INTO users (id, name, email, email_verified, friend_code)
        VALUES (${inviterId}, 'Inviter', 'inviter@example.com', true, '00000000')`
    }).pipe(
      Effect.provide(DatabaseLayer),
      Effect.provide(NodeServices.layer),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(testEnv))),
    ),
  )
}
