import { createHash, randomBytes } from "node:crypto"
import {
  CannotAddYourself,
  CreatedInvite,
  Invite,
  InviteId,
  InviteNotFound,
  InvitePreview,
  InviteToken,
  type Me,
  Person,
  UserId,
} from "@settle/domain"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import * as Env from "../Env.ts"
import { Friends } from "../friends/Friends.ts"

const InviteRow = Schema.Struct({
  id: InviteId,
  createdAt: Schema.DateTimeUtcFromDate,
  expiresAt: Schema.DateTimeUtcFromDate,
  claimed: Schema.Boolean,
})

const hash = (token: string) => createHash("sha256").update(token).digest("hex")

const make = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const friends = yield* Friends
  const ownerEmails = yield* Env.ownerEmails

  const isUsable = sql`accepted_by IS NULL AND revoked_at IS NULL AND expires_at > now()`
  const columns = sql`id, created_at, expires_at, claimed_email IS NOT NULL AS claimed`

  const usableInvitesFrom = SqlSchema.findAll({
    Request: UserId,
    Result: InviteRow,
    execute: (inviter) => sql`
      SELECT ${columns} FROM invites
      WHERE inviter_id = ${inviter} AND ${isUsable}
      ORDER BY created_at DESC`,
  })

  const insertInvite = SqlSchema.findOne({
    Request: Schema.Struct({ inviter: UserId, tokenHash: Schema.String }),
    Result: InviteRow,
    execute: ({ inviter, tokenHash }) => sql`
      INSERT INTO invites (inviter_id, token_hash, expires_at)
      VALUES (${inviter}, ${tokenHash}, now() + interval '7 days')
      RETURNING ${columns}`,
  })

  const inviterOf = SqlSchema.findOneOption({
    Request: InviteToken,
    Result: Person,
    execute: (token) => sql`
      SELECT users.id, users.name, users.image
      FROM invites JOIN users ON users.id = inviter_id
      WHERE token_hash = ${hash(token)} AND ${isUsable}`,
  })

  const list = Effect.fn("Invites.list")(function* (me: UserId) {
    const rows = yield* Effect.orDie(usableInvitesFrom(me))
    return rows.map((row) => new Invite(row))
  })

  const create = Effect.fn("Invites.create")(function* (me: UserId) {
    const token = InviteToken.make(randomBytes(32).toString("base64url"))
    const row = yield* Effect.orDie(insertInvite({ inviter: me, tokenHash: hash(token) }))
    return new CreatedInvite({ invite: new Invite(row), token })
  })

  const revoke = Effect.fn("Invites.revoke")(function* (me: UserId, id: InviteId) {
    const revoked = yield* Effect.orDie(sql`
      UPDATE invites SET revoked_at = now()
      WHERE id = ${id} AND inviter_id = ${me} AND ${isUsable}
      RETURNING id`)
    if (revoked.length === 0) return yield* new InviteNotFound()
  })

  const preview = Effect.fn("Invites.preview")(function* (token: InviteToken) {
    const inviter = yield* Effect.orDie(inviterOf(token))
    if (Option.isNone(inviter)) return yield* new InviteNotFound()
    return new InvitePreview({ inviter: inviter.value })
  })

  const maySignUp = Effect.fn("Invites.maySignUp")(function* (email: string, token: unknown) {
    const normalised = email.toLowerCase()
    if (ownerEmails.has(normalised)) return true
    if (!Schema.is(InviteToken)(token)) return false

    // One statement, so two people signing up at once cannot both claim it.
    const claimed = yield* Effect.orDie(sql`
      UPDATE invites SET claimed_email = ${normalised}
      WHERE token_hash = ${hash(token)} AND ${isUsable}
        AND (claimed_email IS NULL OR claimed_email = ${normalised})
      RETURNING id`)
    return claimed.length > 0
  })

  const accept = Effect.fn("Invites.accept")(function* (me: Me, token: InviteToken) {
    yield* Effect.gen(function* () {
      const [invite] = yield* sql<{ id: string; inviterId: UserId }>`
        SELECT id, inviter_id FROM invites
        WHERE token_hash = ${hash(token)} AND ${isUsable}
          AND (claimed_email IS NULL OR claimed_email = ${me.email.toLowerCase()})
        FOR UPDATE`
      if (invite === undefined) return yield* new InviteNotFound()
      if (invite.inviterId === me.id) return yield* new CannotAddYourself()

      yield* sql`UPDATE invites SET accepted_by = ${me.id} WHERE id = ${invite.id}`
      yield* friends.connect(me.id, invite.inviterId)
    }).pipe(sql.withTransaction, Effect.catchTag("SqlError", Effect.die))
  })

  return {
    list,
    create,
    revoke,
    preview,
    accept,
    /**
     * Whether a new user may be created. Claims the invite for that email, so
     * the same link cannot let a second person in.
     */
    maySignUp,
  }
})

export class Invites extends Context.Service<Invites, Effect.Success<typeof make>>()(
  "@settle/server/Invites",
) {
  static readonly layer = Layer.effect(Invites, make)
}
