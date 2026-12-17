import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router"
import { StandalonePage } from "@/components/Page"
import { NotFoundMessage } from "@/components/StatusPages"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => (
    <StandalonePage>
      <NotFoundMessage />
    </StandalonePage>
  ),
})
