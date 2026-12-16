import { defineConfig } from "vitest/config"
import { testEnv } from "./apps/server/test/support/env.ts"

export default defineConfig({
  test: {
    projects: [
      {
        test: { name: "domain", include: ["packages/domain/test/**/*.test.ts"] },
      },
      {
        test: {
          name: "server",
          include: ["apps/server/test/**/*.test.ts"],
          env: testEnv,
          globalSetup: "apps/server/test/support/createDatabase.ts",
        },
      },
    ],
  },
})
