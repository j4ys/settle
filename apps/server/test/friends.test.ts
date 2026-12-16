import { assert, layer } from "@effect/vitest"
import { FriendCode, type FriendsOverview } from "@settle/domain"
import { Effect } from "effect"
import { TestApp } from "./support/TestApp.ts"

/** The overview as names, which is easier to compare. */
const names = (overview: FriendsOverview) => ({
  friends: overview.friends.map((friend) => friend.person.name),
  incoming: overview.incoming.map((request) => request.person.name),
  outgoing: overview.outgoing.map((request) => request.person.name),
})

const people = Effect.gen(function* () {
  const app = yield* TestApp
  const [asha, ben, chen] = yield* Effect.all([
    app.signUp("Asha"),
    app.signUp("Ben"),
    app.signUp("Chen"),
  ])
  const request = (from: typeof asha, to: typeof asha) =>
    from.api.friends.sendRequest({ payload: { friendCode: to.me.friendCode } })
  const overview = (person: typeof asha) => Effect.map(person.api.friends.overview(), names)
  const relationship = (from: typeof asha, to: typeof asha) =>
    Effect.map(
      from.api.friends.lookup({ params: { friendCode: to.me.friendCode } }),
      (result) => result.relationship,
    )
  return { asha, ben, chen, request, overview, relationship }
})

layer(TestApp.layer)("Friends", (it) => {
  it.effect("become friends only after the other person accepts", () =>
    Effect.gen(function* () {
      const { asha, ben, request, overview, relationship } = yield* people
      assert.strictEqual(yield* relationship(asha, ben), "none")

      assert.strictEqual((yield* request(asha, ben)).outcome, "requested")
      assert.deepStrictEqual(yield* overview(asha), {
        friends: [],
        incoming: [],
        outgoing: ["Ben"],
      })
      assert.deepStrictEqual(yield* overview(ben), {
        friends: [],
        incoming: ["Asha"],
        outgoing: [],
      })
      assert.strictEqual(yield* relationship(asha, ben), "requestSent")
      assert.strictEqual(yield* relationship(ben, asha), "requestReceived")

      const [incoming] = (yield* ben.api.friends.overview()).incoming
      assert.isDefined(incoming)
      yield* ben.api.friends.acceptRequest({ params: { id: incoming.id } })
      assert.deepStrictEqual(yield* overview(asha), {
        friends: ["Ben"],
        incoming: [],
        outgoing: [],
      })
      assert.deepStrictEqual(yield* overview(ben), {
        friends: ["Asha"],
        incoming: [],
        outgoing: [],
      })
      assert.strictEqual(yield* relationship(ben, asha), "friends")
    }),
  )

  it.effect("cannot accept their own request, or someone else's", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, request, overview } = yield* people
      yield* request(asha, ben)
      const [sent] = (yield* asha.api.friends.overview()).outgoing
      assert.isDefined(sent)
      for (const person of [asha, chen]) {
        const error = yield* Effect.flip(
          person.api.friends.acceptRequest({ params: { id: sent.id } }),
        )
        assert.strictEqual(error._tag, "FriendRequestNotFound")
      }
      const error = yield* Effect.flip(chen.api.friends.deleteRequest({ params: { id: sent.id } }))
      assert.strictEqual(error._tag, "FriendRequestNotFound")
      assert.deepStrictEqual((yield* overview(ben)).incoming, ["Asha"])
    }),
  )

  it.effect("can decline or cancel a request, and ask again later", () =>
    Effect.gen(function* () {
      const { asha, ben, request, overview } = yield* people
      for (const person of [ben, asha]) {
        yield* request(asha, ben)
        const { incoming, outgoing } = yield* person.api.friends.overview()
        const [pending] = [...incoming, ...outgoing]
        assert.isDefined(pending)
        yield* person.api.friends.deleteRequest({ params: { id: pending.id } })
        assert.deepStrictEqual(yield* overview(ben), { friends: [], incoming: [], outgoing: [] })
      }
    }),
  )

  it.effect("are connected at once when both ask, even at the same moment", () =>
    Effect.gen(function* () {
      const { asha, ben, request, overview } = yield* people
      // A single attempt rarely overlaps, so try many times.
      for (let attempt = 0; attempt < 25; attempt++) {
        const results = yield* Effect.all([request(asha, ben), request(ben, asha)], {
          concurrency: "unbounded",
        })
        assert.deepStrictEqual(results.map((result) => result.outcome).sort(), [
          "friends",
          "requested",
        ])
        assert.deepStrictEqual(yield* overview(asha), {
          friends: ["Ben"],
          incoming: [],
          outgoing: [],
        })
        yield* asha.api.friends.remove({ params: { userId: ben.me.id } })
      }
    }),
  )

  it.effect("are asked once, however often the request is sent", () =>
    Effect.gen(function* () {
      const { asha, ben, request, overview } = yield* people
      yield* Effect.all([request(asha, ben), request(asha, ben), request(asha, ben)], {
        concurrency: "unbounded",
      })
      assert.deepStrictEqual((yield* overview(ben)).incoming, ["Asha"])
    }),
  )

  it.effect("cannot be yourself, a stranger's made-up code, or a friend already", () =>
    Effect.gen(function* () {
      const { asha, ben, request } = yield* people
      assert.strictEqual((yield* Effect.flip(request(asha, asha)))._tag, "CannotAddYourself")

      const unknown = { payload: { friendCode: FriendCode.make("ZZZZZZZZ") } }
      const error = yield* Effect.flip(asha.api.friends.sendRequest(unknown))
      assert.strictEqual(error._tag, "PersonNotFound")

      yield* request(asha, ben)
      yield* request(ben, asha)
      assert.strictEqual((yield* Effect.flip(request(asha, ben)))._tag, "AlreadyFriends")
    }),
  )

  it.effect("can be removed by either person", () =>
    Effect.gen(function* () {
      const { asha, ben, chen, request, overview } = yield* people
      yield* request(asha, ben)
      yield* request(ben, asha)
      const notFriends = yield* Effect.flip(
        chen.api.friends.remove({ params: { userId: asha.me.id } }),
      )
      assert.strictEqual(notFriends._tag, "PersonNotFound")

      yield* ben.api.friends.remove({ params: { userId: asha.me.id } })
      assert.deepStrictEqual((yield* overview(asha)).friends, [])
      assert.deepStrictEqual((yield* overview(ben)).friends, [])
    }),
  )

  it.effect("cannot be found by an old code once it is replaced", () =>
    Effect.gen(function* () {
      const { asha, ben, request } = yield* people
      const { friendCode } = yield* asha.api.me.replaceFriendCode()
      assert.strictEqual((yield* asha.api.me.get()).friendCode, friendCode)
      assert.strictEqual((yield* Effect.flip(request(ben, asha)))._tag, "PersonNotFound")
      const found = yield* ben.api.friends.lookup({ params: { friendCode } })
      assert.deepStrictEqual({ ...found.person }, { id: asha.me.id, name: "Asha", image: null })
    }),
  )
})
