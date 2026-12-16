import { randomUUID } from "node:crypto"
import { assert, layer } from "@effect/vitest"
import { INVITE_REQUIRED } from "@settle/domain"
import { Effect } from "effect"
import { SqlClient } from "effect/sql"
import { TestApp } from "./support/TestApp.ts"

const newAccount = (name: string) => ({ name, email: `${randomUUID()}@example.com` })

const userExists = (email: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    return (yield* sql`SELECT 1 FROM users WHERE email = ${email}`).length > 0
  })

layer(TestApp.layer)("Signing up", (it) => {
  it.effect("is refused without an invite, and leaves no account behind", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const stranger = newAccount("Stranger")
      for (const token of [undefined, "nonsense", "A".repeat(43)]) {
        const { cookie, error } = yield* app.signIn(stranger, token)
        assert.strictEqual(error, INVITE_REQUIRED)
        assert.notInclude(cookie, "session_token=")
      }
      assert.isFalse(yield* userExists(stranger.email))
    }),
  )

  it.effect("needs no invite for owners, whatever the letter case", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      for (const email of ["owner@example.com", "second.owner@example.com"]) {
        const { error } = yield* app.signIn({ name: "Owner", email })
        assert.isNull(error)
      }
    }),
  )

  it.effect("is refused when Google has not verified the email", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const { token } = yield* asha.api.invites.create()
      const account = { ...newAccount("Ben"), emailVerified: false }
      assert.strictEqual((yield* app.signIn(account, token)).error, INVITE_REQUIRED)
    }),
  )

  it.effect("lets only one person in per link", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const { token } = yield* asha.api.invites.create()

      const results = yield* Effect.all(
        ["One", "Two", "Three"].map((name) => app.signIn(newAccount(name), token)),
        { concurrency: "unbounded" },
      )
      assert.strictEqual(results.filter((result) => result.error === null).length, 1)
    }),
  )

  it.effect("lets an existing user sign in again without an invite", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const again = yield* app.signIn(asha.account)
      assert.isNull(again.error)
      const api = yield* app.client(again.cookie)
      assert.strictEqual((yield* api.me.get()).id, asha.me.id)
    }),
  )
})

layer(TestApp.layer)("Invites", (it) => {
  it.effect("bring a new person in and make them a friend once they accept", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const { token } = yield* asha.api.invites.create()

      // Before signing in, the link shows who sent it and nothing more.
      const anyone = yield* app.client()
      const { inviter } = yield* anyone.invitePreview.get({ payload: { token } })
      assert.deepStrictEqual({ ...inviter }, { id: asha.me.id, name: "Asha", image: null })

      const { cookie } = yield* app.signIn(newAccount("Ben"), token)
      const ben = yield* app.client(cookie)
      assert.deepStrictEqual((yield* asha.api.friends.overview()).friends, [])
      assert.isTrue((yield* asha.api.invites.list())[0]?.claimed)

      yield* ben.invites.accept({ payload: { token } })
      const { friends } = yield* asha.api.friends.overview()
      assert.deepStrictEqual(
        friends.map((friend) => friend.person.name),
        ["Ben"],
      )
      assert.deepStrictEqual(yield* asha.api.invites.list(), [])
    }),
  )

  it.effect("also work between two existing users, once", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const [asha, ben, chen] = yield* Effect.all([
        app.signUp("Asha"),
        app.signUp("Ben"),
        app.signUp("Chen"),
      ])
      const { token } = yield* asha.api.invites.create()
      yield* ben.api.invites.accept({ payload: { token } })
      const error = yield* Effect.flip(chen.api.invites.accept({ payload: { token } }))
      assert.strictEqual(error._tag, "InviteNotFound")
      assert.deepStrictEqual((yield* chen.api.friends.overview()).friends, [])
    }),
  )

  it.effect("cannot be accepted by anyone but the person who signed up with them", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const [asha, chen] = yield* Effect.all([app.signUp("Asha"), app.signUp("Chen")])
      const { token } = yield* asha.api.invites.create()
      yield* app.signIn(newAccount("Ben"), token)
      const error = yield* Effect.flip(chen.api.invites.accept({ payload: { token } }))
      assert.strictEqual(error._tag, "InviteNotFound")
    }),
  )

  it.effect("cannot be accepted by the sender, and stay usable afterwards", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const asha = yield* app.signUp("Asha")
      const { token } = yield* asha.api.invites.create()
      const error = yield* Effect.flip(asha.api.invites.accept({ payload: { token } }))
      assert.strictEqual(error._tag, "CannotAddYourself")
      assert.strictEqual((yield* asha.api.invites.list()).length, 1)
    }),
  )

  it.effect("stop working when revoked or expired", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const sql = yield* SqlClient.SqlClient
      const [asha, ben] = yield* Effect.all([app.signUp("Asha"), app.signUp("Ben")])

      const revoked = yield* asha.api.invites.create()
      yield* asha.api.invites.revoke({ params: { id: revoked.invite.id } })
      const expired = yield* asha.api.invites.create()
      yield* sql`UPDATE invites SET expires_at = now() WHERE id = ${expired.invite.id}`

      for (const { token } of [revoked, expired]) {
        const accept = yield* Effect.flip(ben.api.invites.accept({ payload: { token } }))
        assert.strictEqual(accept._tag, "InviteNotFound")
        const anyone = yield* app.client()
        const preview = yield* Effect.flip(anyone.invitePreview.get({ payload: { token } }))
        assert.strictEqual(preview._tag, "InviteNotFound")
        const { error } = yield* app.signIn(newAccount("Chen"), token)
        assert.strictEqual(error, INVITE_REQUIRED)
      }
      assert.deepStrictEqual(yield* asha.api.invites.list(), [])
    }),
  )

  it.effect("can be revoked only by the sender", () =>
    Effect.gen(function* () {
      const app = yield* TestApp
      const [asha, ben] = yield* Effect.all([app.signUp("Asha"), app.signUp("Ben")])
      const { invite } = yield* asha.api.invites.create()
      const error = yield* Effect.flip(ben.api.invites.revoke({ params: { id: invite.id } }))
      assert.strictEqual(error._tag, "InviteNotFound")
      assert.strictEqual((yield* asha.api.invites.list()).length, 1)
    }),
  )
})
