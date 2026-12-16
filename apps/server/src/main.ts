import { createServer } from "node:http"
import { NodeHttpServer, NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import * as Env from "./Env.ts"
import { Routes } from "./http/Routes.ts"
import { ServicesLayer } from "./Services.ts"

const HttpServerLayer = Layer.unwrap(
  Effect.map(Env.port, (port) => NodeHttpServer.layer(createServer, { port })),
)

// The server starts listening only once the database is migrated.
const ServerLayer = HttpRouter.serve(Routes).pipe(
  Layer.provide(HttpServerLayer),
  Layer.provide(ServicesLayer),
  Layer.provide(NodeServices.layer),
)

NodeRuntime.runMain(Layer.launch(ServerLayer))
