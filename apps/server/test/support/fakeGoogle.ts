import { randomUUID } from "node:crypto"

export interface GoogleAccount {
  readonly name: string
  readonly email: string
  readonly emailVerified?: boolean
}

const accountIds = new Map<string, string>()

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url")

/** The code Google would put in its redirect. Ours simply contains the account. */
export const codeFor = (account: GoogleAccount) => base64url(account)

const tokensFor = (code: string) => {
  const account: GoogleAccount = JSON.parse(Buffer.from(code, "base64url").toString())
  const id = accountIds.get(account.email) ?? randomUUID()
  accountIds.set(account.email, id)
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: "https://accounts.google.com",
    aud: "test-client-id",
    sub: id,
    email: account.email,
    email_verified: account.emailVerified ?? true,
    name: account.name,
    iat: now,
    exp: now + 3600,
  }
  return {
    access_token: "test-access-token",
    token_type: "Bearer",
    expires_in: 3600,
    id_token: `${base64url({ alg: "RS256", kid: "test" })}.${base64url(claims)}.test-signature`,
  }
}

/** Answers Google's token endpoint. Tests must not reach any other address. */
export const fakeGoogleFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init)
  if (request.url !== "https://oauth2.googleapis.com/token") {
    throw new Error(`Unexpected request to ${request.url}`)
  }
  const code = new URLSearchParams(await request.text()).get("code")
  return Response.json(tokensFor(code ?? ""))
}
