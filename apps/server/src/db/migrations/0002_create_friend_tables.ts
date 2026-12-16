import { Effect } from "effect"
import { SqlClient } from "effect/sql"

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient

  // One row per pair of friends, smaller id first.
  yield* sql`
    CREATE TABLE friendships (
      user_a uuid NOT NULL REFERENCES users (id),
      user_b uuid NOT NULL REFERENCES users (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_a, user_b),
      CHECK (user_a < user_b)
    )`
  yield* sql`CREATE INDEX friendships_user_b_idx ON friendships (user_b)`

  // Pending requests only. The row is deleted once the request is answered.
  yield* sql`
    CREATE TABLE friend_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      from_user uuid NOT NULL REFERENCES users (id),
      to_user uuid NOT NULL REFERENCES users (id),
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK (from_user <> to_user)
    )`
  yield* sql`
    CREATE UNIQUE INDEX friend_requests_pair_idx
      ON friend_requests (LEAST(from_user, to_user), GREATEST(from_user, to_user))`
  yield* sql`CREATE INDEX friend_requests_from_user_idx ON friend_requests (from_user)`
  yield* sql`CREATE INDEX friend_requests_to_user_idx ON friend_requests (to_user)`

  yield* sql`
    CREATE TABLE invites (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      token_hash text NOT NULL UNIQUE,
      inviter_id uuid NOT NULL REFERENCES users (id),
      expires_at timestamptz NOT NULL,
      claimed_email text,
      accepted_by uuid REFERENCES users (id),
      revoked_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
  yield* sql`CREATE INDEX invites_inviter_id_idx ON invites (inviter_id)`
})
