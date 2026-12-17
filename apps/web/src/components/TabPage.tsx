import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { HouseIcon, LayoutGridIcon, PlusIcon, UsersIcon } from "lucide-react"
import type { ReactNode } from "react"
import { UserAvatar } from "@/components/UserAvatar"
import { friendsQuery, useMe } from "@/lib/api"
import type { Mood } from "@/lib/home"

/** Home, Friends or Groups: the pages that have the bottom bar on a phone. */
export function TabPage({
  title,
  detail,
  action,
  mood,
  children,
}: {
  title: string
  /** A short line below the title. */
  detail?: string
  action?: ReactNode
  /** Shows your monster larger, also on a wide screen. */
  mood?: Mood
  children: ReactNode
}) {
  const me = useMe()
  return (
    <div className="flex flex-1 flex-col pb-28 md:pb-12">
      <header className="flex items-center justify-between gap-2 pt-5 pb-4 md:pt-10 md:pb-6">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[32px]">
            {title}
          </h1>
          {detail !== undefined && <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <Link
            to="/account"
            aria-label="Account"
            className={mood === undefined ? "rounded-full md:hidden" : "rounded-full"}
          >
            <UserAvatar person={me} size={mood === undefined ? 44 : 64} mood={mood} />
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
    "relative flex h-13 w-20 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-subtle-foreground data-[status=active]:text-foreground"

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-21 items-start justify-around border-t bg-background pt-1.5 md:hidden"
    >
      <Link to="/" className={link} activeOptions={{ exact: true, includeSearch: false }}>
        <HouseIcon className="size-5" />
        Home
      </Link>
      <Link to="/friends" className={link}>
        <UsersIcon className="size-5" />
        Friends
        {requests > 0 && (
          <span className="absolute top-0.5 left-12">
            <RequestBadge count={requests} />
          </span>
        )}
      </Link>
      <Link to="/groups" className={link}>
        <LayoutGridIcon className="size-5" />
        Groups
      </Link>
      <Link
        to="/expenses/new"
        aria-label="Add expense"
        className="flex size-13 items-center justify-center rounded-full bg-primary text-primary-foreground"
      >
        <PlusIcon className="size-6" />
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
