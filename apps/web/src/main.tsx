import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { Toaster } from "@/components/ui/sonner"
import { errorMessage } from "./lib/api"
import { routeTree } from "./routeTree.gen"
import "./index.css"

const queryClient: QueryClient = new QueryClient({
  mutationCache: new MutationCache({
    onError: (error) => toast.error(errorMessage(error)),
    // The app is small enough to simply refetch what is on screen after any
    // change. Failures count too: they usually mean the screen was out of date.
    onSettled: () => queryClient.invalidateQueries(),
  }),
})

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // TanStack Query does the caching.
  defaultPreloadStaleTime: 0,
})

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

const root = document.getElementById("root")
if (!root) throw new Error("index.html has no #root element")

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
)
