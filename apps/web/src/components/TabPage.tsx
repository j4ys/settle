import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LayoutGridIcon, PlusIcon, UsersIcon } from "lucide-react"
import type { ReactNode } from "react"
import { UserAvatar } from "@/components/UserAvatar"
import { friendsQuery, useMe } from "@/lib/api"

/** Friends or Groups: the two pages that have the bottom bar on a phone. */
export function TabPage({
  title,
  action,
  children,
}: {
  title: string
  action: ReactNode
  children: ReactNode
}) {
  const me = useMe()
  return (
    <div className="flex flex-1 flex-col pb-28 md:pb-12">
      <header className="flex items-center justify-between gap-2 pt-5 pb-4 md:pt-10 md:pb-6">
        <h1 className="text-[28px] font-semibold tracking-[-0.02em] md:text-[32px]">{title}</h1>
        <div className="flex items-center gap-2">
          {action}
          <Link to="/account" aria-label="Account" className="rounded-full md:hidden">
            <UserAvatar person={me} size={44} />
          </Link>
        </div>
      </header>
      {children}
      <BottomBar />
    </div>
  )
}

function BottomBar() {
  const { data: friends } = useQuery(friendsQuery)
  const requests = friends?.incoming.length ?? 0
  const link =
    "relative flex h-13 w-24 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-subtle-foreground data-[status=active]:text-foreground"

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-21 items-start justify-around border-t bg-background pt-1.5 md:hidden"
    >
      <Link to="/" className={link} activeOptions={{ exact: true }}>
        <UsersIcon className="size-5" />
        Friends
        {requests > 0 && (
          <span className="absolute top-0.5 left-14">
            <RequestBadge count={requests} />
          </span>
        )}
      </Link>
      <Link
        to="/expenses/new"
        aria-label="Add expense"
        className="flex size-13 items-center justify-center rounded-full bg-primary text-primary-foreground"
      >
        <PlusIcon className="size-6" />
      </Link>
      <Link to="/groups" className={link}>
        <LayoutGridIcon className="size-5" />
        Groups
      </Link>
    </nav>
  )
}

export function RequestBadge({ count }: { count: number }) {
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">
      <span aria-hidden>{count}</span>
      <span className="sr-only">
        {count === 1 ? "1 request waiting" : `${count} requests waiting`}
      </span>
    </span>
  )
}
