import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router"
import { Button } from "@/components/ui/button"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => (
    <Message title="Page not found">
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </Message>
  ),
  errorComponent: () => (
    <Message title="Something went wrong">
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </Message>
  ),
})

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-lg font-medium">{title}</h1>
      {children}
    </main>
  )
}
