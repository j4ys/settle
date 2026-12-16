/** Tests never use `.env`, so they cannot touch the development database. */
export const testEnv = {
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? "postgres://settle:settle@localhost:5433/settle_test",
  APP_URL: "http://localhost:5180",
  BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
  GOOGLE_CLIENT_ID: "test-client-id",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
  OWNER_EMAILS: "owner@example.com, Second.Owner@example.com",
}

/** Added to the database before the tests, so there is someone to send invites. */
export const inviterId = "00000000-0000-4000-8000-000000000001"
