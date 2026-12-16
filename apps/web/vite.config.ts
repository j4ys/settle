import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

const root = fileURLToPath(new URL("../..", import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, "")
  const appUrl = new URL(env.APP_URL ?? "http://localhost:5180")

  return {
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      // The port must match APP_URL, because Google redirects back to it.
      port: Number(appUrl.port || 5180),
      strictPort: true,
      proxy: { "/api": `http://localhost:${env.PORT ?? 3100}` },
    },
  }
})
