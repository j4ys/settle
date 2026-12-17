import { type Me, TooManyRequests } from "@settle/domain"
import { Context, Effect, Layer } from "effect"
import { RateLimiter } from "effect/persistence"

/**
 * How often one person may try something that could be used for guessing.
 * Better Auth limits signing in by itself. Counts are kept in memory, so a
 * restart clears them.
 */
export class Limits extends Context.Service<Limits>()("@settle/server/Limits", {
  make: Effect.gen(function* () {
    const limiter = yield* RateLimiter.RateLimiter
    const perMinute = (name: string, limit: number) => (me: Me) =>
      limiter
        .consume({ key: `${name}:${me.id}`, limit, window: "1 minute" })
        .pipe(Effect.mapError(() => new TooManyRequests()))

    return { friendCode: perMinute("friend-code", 30), invite: perMinute("invite", 30) }
  }),
}) {
  static readonly layer = Layer.effect(Limits, Limits.make).pipe(
    Layer.provide(RateLimiter.layer),
    Layer.provide(RateLimiter.layerStoreMemory),
  )
}
