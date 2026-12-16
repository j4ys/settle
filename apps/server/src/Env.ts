import { Config, Schema } from "effect"

/** Like `Config.Redacted`, but a variable that is set to nothing counts as missing. */
const secret = (name: string, minLength = 1) =>
  Config.schema(Schema.RedactedFromValue(Schema.String.check(Schema.isMinLength(minLength))), name)

export const databaseUrl = secret("DATABASE_URL")

export const port = Config.Port("PORT")

export const authEnv = Config.all({
  appUrl: Config.URL("APP_URL"),
  secret: secret("BETTER_AUTH_SECRET", 32),
  googleClientId: Config.NonEmptyString("GOOGLE_CLIENT_ID"),
  googleClientSecret: secret("GOOGLE_CLIENT_SECRET"),
})

/** Emails that can sign up without an invite, in lower case. */
export const ownerEmails = Config.NonEmptyString("OWNER_EMAILS").pipe(
  Config.map((list) => new Set(list.split(",").map((email) => email.trim().toLowerCase()))),
)
