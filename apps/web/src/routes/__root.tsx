import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router"
import { CenteredPage } from "@/components/CenteredPage"
import { Button } from "@/components/ui/button"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => (
    <CenteredPage title="Page not found">
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </CenteredPage>
  ),
  errorComponent: () => (
    <CenteredPage title="Something went wrong">
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </CenteredPage>
  ),
})
