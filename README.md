# Settle

A self-hosted app for sharing expenses with friends and groups.

You can add friends by invite link, friend code or QR code, split expenses with
one friend or a group (equally, by percentage or by custom amounts), and record
payments to settle up. The home page shows what is open and where your money
goes. Signing up needs an invite, and the only login is Google.

The [project plan](docs/plan.md) lists the features and the build order. Phases 0
to 4 are done. For Phase 5, see [how to deploy it](docs/deployment.md).

## Run it locally

You need Node 26, pnpm 9, and Docker or Podman.

1. Install dependencies and start Postgres (on port 5433):

   ```sh
   pnpm install
   pnpm db:up
   ```

2. Create a Google OAuth client at
   <https://console.cloud.google.com/apis/credentials>. Choose "Web application"
   and add this authorised redirect URI:

   ```
   http://localhost:5180/api/auth/callback/google
   ```

3. Copy `.env.example` to `.env`. Fill in the Google client id and secret, put
   your own Google email in `OWNER_EMAILS`, and generate `BETTER_AUTH_SECRET`
   with `openssl rand -base64 32`.

4. Start the app and open <http://localhost:5180>:

   ```sh
   pnpm dev
   ```

Database migrations run each time the server starts.

## Commands

| Command                     | What it does                                                                 |
| --------------------------- | ---------------------------------------------------------------------------- |
| `pnpm dev`                  | Runs the server and web app, restarting on changes                           |
| `pnpm test`                 | Runs all tests. Needs Postgres running. Uses its own `settle_test` database. |
| `pnpm typecheck`            | Checks types in every package                                                |
| `pnpm lint` / `pnpm format` | Checks / fixes style and formatting                                          |
| `pnpm build`                | Builds the web app                                                           |

## Adding things

- **An API endpoint**: define it in `packages/domain/src/Api.ts`, then implement
  it in `apps/server/src/http`. The web client picks it up automatically.
- **A migration**: add a numbered file in `apps/server/src/db/migrations` and
  list it in `index.ts`.
- **A shadcn component**: run `pnpm dlx shadcn@latest add <name>` in `apps/web`.
