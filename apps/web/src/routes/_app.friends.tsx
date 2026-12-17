import type { FriendRequestId, FriendsOverview } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import { ClockIcon, UserPlusIcon } from "lucide-react"
import { BalanceSummary } from "@/components/Balance"
import { ListSection, SectionTitle } from "@/components/Card"
import { IncomingRequest } from "@/components/IncomingRequest"
import { NewUser } from "@/components/NewUser"
import { TabPage } from "@/components/TabPage"
import { Totals } from "@/components/Totals"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api, friendsQuery } from "@/lib/api"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/friends")({
  loader: ({ context }) => context.queryClient.ensureQueryData(friendsQuery),
  component: FriendsPage,
})

function FriendsPage() {
  const { data } = useSuspenseQuery(friendsQuery)
  const isNew =
    data.friends.length === 0 && data.incoming.length === 0 && data.outgoing.length === 0

  return (
    <TabPage
      title="Friends"
      action={
        <Button asChild variant="outline" size="sm">
          <Link to="/add">
            <UserPlusIcon />
            Add friend
          </Link>
        </Button>
      }
    >
      {isNew ? <NewUser /> : <Overview data={data} />}
    </TabPage>
  )
}

function Overview({ data }: { data: FriendsOverview }) {
  const { friends, incoming, outgoing } = data
  const cancel = useMutation({
    mutationFn: (id: FriendRequestId) =>
      Effect.runPromise(api.friends.deleteRequest({ params: { id } })),
  })

  return (
    <div className="flex flex-col gap-5">
      {friends.length > 0 && (
        <Totals
          balances={friends.flatMap((friend) => friend.balances)}
          hasExpenses={friends.some((friend) => friend.hasExpenses)}
        />
      )}

      {incoming.length > 0 && (
        <ListSection title="Wants to be friends">
          {incoming.map((request) => (
            <IncomingRequest key={request.id} request={request} />
          ))}
        </ListSection>
      )}

      {friends.length > 0 ? (
        <ListSection title="Your friends">
          {friends.map(({ person, balances, hasExpenses }) => (
            <li key={person.id}>
              <Link
                to="/people/$userId"
                params={{ userId: person.id }}
                className="flex min-h-16 items-center gap-3 py-2.5"
              >
                <UserAvatar person={person} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                  {person.name}
                </span>
                <span className="shrink-0">
                  <BalanceSummary balances={balances} hasExpenses={hasExpenses} />
                </span>
              </Link>
            </li>
          ))}
        </ListSection>
      ) : (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Your friends</SectionTitle>
          <p className="rounded-card border border-dashed px-5 py-5 text-center text-sm leading-normal text-muted-foreground">
            No friends yet.{" "}
            {incoming[0] !== undefined &&
              `Accept ${firstName(incoming[0].person.name)}’s request, or `}
            <Link to="/add" className="font-medium text-foreground underline underline-offset-2">
              {incoming.length > 0 ? "invite someone" : "Invite someone"}
            </Link>
            .
          </p>
        </section>
      )}

      {outgoing.length > 0 && (
        <ListSection title="Waiting for an answer">
          {outgoing.map(({ id, person }) => (
            <li key={id} className="flex min-h-16 items-center gap-3">
              <UserAvatar person={person} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{person.name}</span>
                <span className="flex items-center gap-1 text-[13px] text-subtle-foreground">
                  <ClockIcon className="size-[13px]" />
                  Request sent
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="-mr-1 px-3"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(id)}
              >
                Cancel
              </Button>
            </li>
          ))}
        </ListSection>
      )}
    </div>
  )
}
