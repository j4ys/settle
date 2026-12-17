import { Layer } from "effect"
import { Auth } from "./auth/Auth.ts"
import { DatabaseLayer } from "./db/Database.ts"
import { Balances } from "./expenses/Balances.ts"
import { Expenses } from "./expenses/Expenses.ts"
import { Friends } from "./friends/Friends.ts"
import { Groups } from "./groups/Groups.ts"
import { History } from "./history/History.ts"
import { Insights } from "./insights/Insights.ts"
import { Invites } from "./invites/Invites.ts"
import { Settlements } from "./settlements/Settlements.ts"

/** Everything the routes need, on top of the platform services. */
export const ServicesLayer = Auth.layer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(Invites.layer, Expenses.layer, Settlements.layer, Insights.layer),
  ),
  Layer.provideMerge(History.layer),
  Layer.provideMerge(Groups.layer),
  Layer.provideMerge(Friends.layer),
  Layer.provideMerge(Balances.layer),
  Layer.provideMerge(DatabaseLayer),
)
