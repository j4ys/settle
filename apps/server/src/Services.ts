import { Layer } from "effect"
import { Auth } from "./auth/Auth.ts"
import { DatabaseLayer } from "./db/Database.ts"
import { Friends } from "./friends/Friends.ts"
import { Invites } from "./invites/Invites.ts"

/** Everything the routes need, on top of the platform services. */
export const ServicesLayer = Auth.layer.pipe(
  Layer.provideMerge(Invites.layer),
  Layer.provideMerge(Friends.layer),
  Layer.provideMerge(DatabaseLayer),
)
