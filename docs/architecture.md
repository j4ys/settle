# Architecture

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Language | TypeScript 7 on Node 26 | Node runs the server's `.ts` files directly, so it has no build step. |
| Backend | Effect 4 (`effect/http-api`) | One API definition gives validation, typed errors and a typed client. |
| Database | Postgres 18 via `@effect/sql-pg` | Plain SQL with Effect transactions. Balance queries are easier to read in SQL than in an ORM. |
| Auth | Better Auth, Google only | Sessions are stored in our own Postgres. |
| Frontend | React 19, Vite, TanStack Router and Query | The app sits behind a login, so it needs no server rendering. |
| UI | shadcn/ui on Tailwind 4 | Components are copied into the repo and can be edited. |
| Tests | Vitest with `@effect/vitest` | Effect programs run directly as tests. |
| Lint and format | Biome | One tool and one config file. |
| Packages | pnpm workspaces | Enough for three packages. |

## Repository layout

```
apps/
  server/     Effect HTTP server, Better Auth, SQL migrations
  web/        React app
packages/
  domain/     Shared by both: schemas, API definition, money and split logic
docs/
```

`domain` has no I/O and imports neither app. The browser and the server use the
same split function, so the preview a user sees is exactly what gets saved.

## Requests

The browser talks to a single origin. In development Vite proxies `/api` to the
server. In production the server also serves the built web app. This keeps
cookies simple and means no CORS setup.

| Path | Handled by |
|---|---|
| `/api/auth/*` | Better Auth |
| `/api/*` | Effect HTTP API |
| everything else | Web app |

For each API request, auth middleware reads the session cookie through Better
Auth and provides a `CurrentUser`. Handlers call services, and services hold the
SQL and the permission checks.

## Rules for server code

- Services check permissions themselves. Handlers only translate HTTP.
- If a user may not see something, the API answers "not found", so ids reveal
  nothing.
- Expected failures are typed errors with an HTTP status in the API definition.
  Anything else is a bug: it is logged and returned as a plain 500.
- A change that touches several tables runs in one transaction.

## Authentication

- Better Auth owns `users`, `sessions`, `accounts` and `verifications`.
- Our migrations create those tables, so there is one migration history. A test
  compares them with what Better Auth expects and fails if an upgrade needs a
  schema change.
- Better Auth needs the `pg` driver, while `@effect/sql-pg` has its own. The
  server therefore keeps two small connection pools to the same database, and
  they cannot share a transaction.
- Sign-up is invite-only. The invite token travels with the Google redirect, and
  a hook that runs before a user is created claims the invite for that email. If
  creating the user then fails, the same person can simply try again.
- After Google, the user returns to `/invite/<token>` to accept the friendship.

## Security

- Session cookies are `HttpOnly` and `SameSite=Lax`, and `Secure` in production.
- Invite tokens are 256-bit random values. Invites store only a SHA-256 hash, so
  a link can be copied only when it is created.
- Anyone holding a valid invite link can see the inviter's name and id.
- Friend codes are 8 characters from a 32-character alphabet, about a trillion
  combinations. Lookup is exact and needs a login.
- One person can try 30 friend codes and 30 invites a minute (`http/Limits.ts`).
  Better Auth limits signing in by address, in production only. It trusts the
  address from Caddy, which replaces any that the browser sends.
- The browser may load scripts only from our own address (`deploy/Caddyfile`), so
  `index.html` cannot contain any.
- A lookup returns only the id and name, never email.

## Deployment

One DigitalOcean droplet running Docker Compose:

```
internet -> Caddy (HTTPS, web app) -> API (Node) -> Postgres (volume)
                                                       |
                                           nightly pg_dump -> bucket
```

- [deployment.md](deployment.md) has the steps. The files are in `deploy`.
- Only Caddy is exposed to the internet. It serves the built web app itself and
  passes `/api` on.
- The server builds the images from a clone of this repository.
- Backups go to a bucket at any S3-compatible service.
- Migrations run when the server starts, before it accepts requests.
- The app depends only on `DATABASE_URL`, so moving to managed Postgres later is
  a dump, a restore and a config change.

## Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection |
| `APP_URL` | Public address, used for cookies, login redirects and links |
| `BETTER_AUTH_SECRET` | Signs session cookies |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google login |
| `OWNER_EMAILS` | Comma-separated emails that can sign up without an invite |
| `PORT` | Server port |

The server refuses to start if one is missing or invalid.

## Rules for web code

- Pages live in `apps/web/src/routes`, and one file is one address. `lib/api.ts`
  holds every query and the text for every error.
- Money and dates are formatted only by `lib/money.ts` and `lib/dates.ts`.
- After any successful change, everything on screen is refetched and everything
  else in memory is dropped. With this little data, that is simpler than
  deciding what each change affects.
- Whatever you create gets its id in the browser, once per form. Saving again
  after a lost connection then never creates it twice.
- Profile pictures are monsters drawn from the user id (`lib/monster.ts`). The
  app never shows or sends the Google photo.
- Categories are guessed in the browser by `guessCategory` in `packages/domain`.
  To teach it a word, add it to the list there.
- "Not found" and "no access" show the same page.
- The design follows the mockups, and `design-brief.md` for states without one.
  Colours and corner sizes are variables in `index.css`.
