import { useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router"
import { LogOutIcon } from "lucide-react"
import { toast } from "sonner"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { meQuery, useMe } from "@/lib/api"
import { authClient } from "@/lib/auth"

/** Layout for every page that needs a signed-in user. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery)
    if (me === null) {
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
  },
  component: AppLayout,
})

function AppLayout() {
  return (
    <div className="mx-auto flex min-h-svh max-w-2xl flex-col px-4">
      <header className="flex h-16 items-center justify-between">
        <Link to="/" className="font-medium">
          Settle
        </Link>
        <AccountMenu />
      </header>
      <main className="flex-1 py-4">
        <Outlet />
      </main>
    </div>
  )
}

function AccountMenu() {
  const queryClient = useQueryClient()
  const me = useMe()

  const signOut = async () => {
    const { error } = await authClient.signOut()
    if (error) {
      toast.error("Could not sign out. Please try again.")
      return
    }
    // A full reload drops everything held in memory about this user.
    queryClient.clear()
    window.location.assign("/login")
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
          <UserAvatar name={me.name} image={me.image} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="truncate text-foreground">{me.name}</div>
          <div className="truncate font-normal">{me.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOutIcon />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
