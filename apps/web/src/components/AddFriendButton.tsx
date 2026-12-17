import type { Person, Relationship } from "@settle/domain"
import { useMutation } from "@tanstack/react-query"
import { Effect } from "effect"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

/** Asks a member of one of your groups to be friends. Needs no friend code. */
export function AddFriendButton({
  person,
  relationship,
}: {
  person: Person
  relationship: Relationship
}) {
  const send = useMutation({
    mutationFn: () =>
      Effect.runPromise(api.friends.sendRequest({ payload: { userId: person.id } })),
    onSuccess: ({ outcome }) =>
      toast.success(outcome === "friends" ? "You are now friends" : "Request sent"),
  })
  if (relationship === "friends" || relationship === "self") return null
  if (relationship === "requestSent") {
    return <span className="text-[13px] text-subtle-foreground">Request sent</span>
  }
  return (
    <Button
      variant="outline"
      size="sm"
      aria-label={`${relationship === "none" ? "Add" : "Accept"} ${person.name} as a friend`}
      pending={send.isPending}
      onClick={() => send.mutate()}
    >
      {relationship === "none" ? "Add friend" : "Accept"}
    </Button>
  )
}
