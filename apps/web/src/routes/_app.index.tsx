import type { FriendRequestId, UserId } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import { UserPlusIcon } from "lucide-react"
import type { ReactNode } from "react"
import { ConfirmButton } from "@/components/ConfirmButton"
import { PersonRow } from "@/components/PersonRow"
import { Button } from "@/components/ui/button"
import { api, friendsQuery } from "@/lib/api"

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(friendsQuery),
  component: FriendsPage,
})

function FriendsPage() {
  const { data } = useSuspenseQuery(friendsQuery)

  const accept = useMutation({
    mutationFn: (id: FriendRequestId) =>
      Effect.runPromise(api.friends.acceptRequest({ params: { id } })),
  })
  const deleteRequest = useMutation({
    mutationFn: (id: FriendRequestId) =>
      Effect.runPromise(api.friends.deleteRequest({ params: { id } })),
  })
  const remove = useMutation({
    mutationFn: (userId: UserId) => Effect.runPromise(api.friends.remove({ params: { userId } })),
  })
  const busy = accept.isPending || deleteRequest.isPending || remove.isPending

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-medium">Friends</h1>
        <Button asChild>
          <Link to="/add">
            <UserPlusIcon />
            Add friend
          </Link>
        </Button>
      </div>

      {data.incoming.length > 0 && (
        <Section title="Wants to be friends">
          {data.incoming.map(({ id, person }) => (
            <li key={id}>
              <PersonRow person={person}>
                <Button size="sm" disabled={busy} onClick={() => accept.mutate(id)}>
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => deleteRequest.mutate(id)}
                >
                  Decline
                </Button>
              </PersonRow>
            </li>
          ))}
        </Section>
      )}

      {data.friends.length > 0 ? (
        <ul className="divide-y">
          {data.friends.map(({ person }) => (
            <li key={person.id}>
              <PersonRow person={person}>
                <ConfirmButton
                  label="Remove"
                  title={`Remove ${person.name}?`}
                  description="You will disappear from each other's friends list. You can add them again later."
                  disabled={busy}
                  onConfirm={() => remove.mutate(person.id)}
                />
              </PersonRow>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
          No friends yet. Send an invite link, or add someone by their friend code.
        </p>
      )}

      {data.outgoing.length > 0 && (
        <Section title="Waiting for an answer">
          {data.outgoing.map(({ id, person }) => (
            <li key={id}>
              <PersonRow person={person}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => deleteRequest.mutate(id)}
                >
                  Cancel
                </Button>
              </PersonRow>
            </li>
          ))}
        </Section>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="divide-y">{children}</ul>
    </section>
  )
}
