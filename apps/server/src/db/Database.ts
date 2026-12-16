import { PgClient, PgMigrator } from "@effect/sql-pg"
import { Effect, Layer, String as Str } from "effect"
import * as Env from "../Env.ts"
import { migrations } from "./migrations/index.ts"

/** Connects to Postgres. Columns are snake_case in SQL and camelCase in TypeScript. */
const ClientLayer = Layer.unwrap(
  Effect.map(Env.databaseUrl, (url) =>
    PgClient.layer({
      url,
      applicationName: "settle",
      transformQueryNames: Str.camelToSnake,
      transformResultNames: Str.snakeToCamel,
    }),
  ),
)

const MigratorLayer = PgMigrator.layer({ loader: PgMigrator.fromRecord(migrations) })

/** The database client. Pending migrations run before anything else can use it. */
export const DatabaseLayer = MigratorLayer.pipe(Layer.provideMerge(ClientLayer))
