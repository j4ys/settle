import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { PageSkeleton } from "@/components/Skeletons"
import { ErrorPage, NotFound } from "@/components/StatusPages"
import { Toaster } from "@/components/ui/sonner"
import { errorMessage, tagOf } from "./lib/api"
import { routeTree } from "./routeTree.gen"
import "./index.css"

const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Trying again does not help when the server has already answered.
      retry: (count, error) => tagOf(error) === "HttpClientError" && count < 2,
    },
    // Fail at once when offline. Otherwise a save would wait silently, and then
    // happen later without anyone noticing.
    mutations: { networkMode: "always" },
  },
  mutationCache: new MutationCache({
    onError: (error) => toast.error(errorMessage(error)),
    // The app is small enough to simply refetch everything after any change. What
    // is not on screen is dropped first, so the next page never shows old balances.
    onSuccess: () => {
      // An error from an earlier try is no longer true.
      toast.dismiss()
      queryClient.removeQueries({
        type: "inactive",
        predicate: (query) => query.queryKey[0] !== "me",
      })
    },
    // Failures count too: they usually mean the screen was out of date.
    onSettled: (_data, error) => {
      const refreshed = queryClient.invalidateQueries()
      // A button stays busy until the new data is there. After a failure it must
      // not, because refreshing can also take long on a bad connection.
      return error === null ? refreshed : undefined
    },
  }),
})

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // TanStack Query does the caching.
  defaultPreloadStaleTime: 0,
  defaultPendingMs: 200,
  defaultPendingMinMs: 300,
  defaultPendingComponent: PageSkeleton,
  defaultNotFoundComponent: NotFound,
  defaultErrorComponent: ErrorPage,
  scrollRestoration: true,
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
