import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router"
import { HouseIcon, LayoutGridIcon, PlusIcon, UsersIcon } from "lucide-react"
import { Logo } from "@/components/Logo"
import { OfflineBanner } from "@/components/OfflineBanner"
import { StandaloneErrorPage } from "@/components/StatusPages"
import { RequestBadge } from "@/components/TabPage"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { friendsQuery, meQuery, useMe } from "@/lib/api"

/** Layout for every page that needs a signed-in user. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    if (me === null) {
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
  },
  errorComponent: StandaloneErrorPage,
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="flex min-h-svh flex-col">
      <DesktopHeader />
      <OfflineBanner />
      <main className="mx-auto flex w-full max-w-[712px] flex-1 flex-col px-5">
        <Outlet />
      </main>
    </div>
  )
}

/** On a phone the bottom bar does this job. See `BottomBar`. */
function DesktopHeader() {
  const me = useMe()
  const { data: friends } = useQuery(friendsQuery)
  const requests = friends?.incoming.length ?? 0
  const link =
    "flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-muted-foreground hover:bg-muted data-[status=active]:bg-muted data-[status=active]:text-foreground [&_svg]:size-[18px]"

  return (
    <header className="sticky top-0 z-40 border-b bg-background max-md:hidden">
      <div className="mx-auto flex h-16 max-w-[1096px] items-center gap-2 px-5">
        <Link to="/" className="mr-3">
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex gap-1">
          <Link to="/" className={link} activeOptions={{ exact: true, includeSearch: false }}>
            <HouseIcon />
            Home
          </Link>
          <Link to="/friends" className={link}>
            <UsersIcon />
            Friends
            {requests > 0 && <RequestBadge count={requests} />}
          </Link>
          <Link to="/groups" className={link}>
            <LayoutGridIcon />
            Groups
          </Link>
        </nav>
        <Button asChild size="sm" className="ml-auto">
          <Link to="/expenses/new">
            <PlusIcon />
            Add expense
          </Link>
        </Button>
        <Link to="/account" aria-label="Account" className="ml-3 rounded-full">
          <UserAvatar person={me} />
        </Link>
      </div>
    </header>
  )
}
