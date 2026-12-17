import type { FriendRequest } from "@settle/domain"
import { useMutation } from "@tanstack/react-query"
import { Effect } from "effect"
import { toast } from "sonner"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

export function IncomingRequest({
  request: { id, person },
  explain = false,
}: {
  request: FriendRequest
  /** Says what it is, where no heading does. */
  explain?: boolean
}) {
  const accept = useMutation({
    mutationFn: () => Effect.runPromise(api.friends.acceptRequest({ params: { id } })),
    onSuccess: () => toast.success("You are now friends"),
  })
  const decline = useMutation({
    mutationFn: () => Effect.runPromise(api.friends.deleteRequest({ params: { id } })),
  })
  const busy = accept.isPending || decline.isPending

  return (
    <li className="flex min-h-17 items-center gap-2.5">
      <UserAvatar person={person} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{person.name}</span>
        {explain && (
          <span className="block text-[13px] leading-snug text-muted-foreground">
            Wants to be friends
          </span>
        )}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="-mr-1 px-2"
        disabled={busy}
        onClick={() => decline.mutate()}
      >
        Decline
      </Button>
      <Button size="sm" disabled={busy} pending={accept.isPending} onClick={() => accept.mutate()}>
        Accept
      </Button>
    </li>
  )
}
