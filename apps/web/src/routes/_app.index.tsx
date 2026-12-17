import type { Friend, FriendRequestId, FriendsOverview } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import { CheckIcon, ClockIcon, LinkIcon, PlusIcon, UserPlusIcon, UsersIcon } from "lucide-react"
import { toast } from "sonner"
import { BalanceSummary } from "@/components/Balance"
import { Card, ListSection, SectionTitle } from "@/components/Card"
import { EmptyState } from "@/components/Page"
import { TabPage } from "@/components/TabPage"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api, friendsQuery } from "@/lib/api"
import { formatMoney, totalsOf } from "@/lib/money"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/")({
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

function NewUser() {
  return (
    <EmptyState
      icon={<UsersIcon />}
      title="Add your first friend"
      actions={
        <>
          <Button asChild>
            <Link to="/add">
              <LinkIcon />
              Invite a friend
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/add" hash="friend-code">
              I have a friend code
            </Link>
          </Button>
        </>
      }
    >
      Settle works between friends. Send someone an invite link, or add a friend who already uses
      Settle with their code.
    </EmptyState>
  )
}

function Overview({ data }: { data: FriendsOverview }) {
  const { friends, incoming, outgoing } = data
  const accept = useMutation({
    mutationFn: (id: FriendRequestId) =>
      Effect.runPromise(api.friends.acceptRequest({ params: { id } })),
    onSuccess: () => toast.success("You are now friends"),
  })
  const remove = useMutation({
    mutationFn: (id: FriendRequestId) =>
      Effect.runPromise(api.friends.deleteRequest({ params: { id } })),
  })
  const busy = accept.isPending || remove.isPending

  return (
    <div className="flex flex-col gap-5">
      {friends.length > 0 && <Totals friends={friends} />}

      {incoming.length > 0 && (
        <ListSection title="Wants to be friends">
          {incoming.map(({ id, person }) => (
            <li key={id} className="flex min-h-17 items-center gap-2.5">
              <UserAvatar person={person} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{person.name}</span>
              <Button
                variant="ghost"
                size="sm"
                className="-mr-1 px-2"
                disabled={busy}
                onClick={() => remove.mutate(id)}
              >
                Decline
              </Button>
              <Button
                size="sm"
                disabled={busy}
                pending={accept.isPending && accept.variables === id}
                onClick={() => accept.mutate(id)}
              >
                Accept
              </Button>
            </li>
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
                disabled={busy}
                onClick={() => remove.mutate(id)}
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

/** Everything you owe and are owed, or what to do when there is nothing yet. */
function Totals({ friends }: { friends: ReadonlyArray<Friend> }) {
  if (friends.every((friend) => !friend.hasExpenses)) {
    return (
      <Card className="flex flex-col gap-4 p-[18px]">
        <div className="flex gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-muted">
            <PlusIcon className="size-5" />
          </span>
          <div>
            <h2 className="text-[17px] font-semibold">Add your first expense</h2>
            <p className="mt-0.5 text-sm leading-normal text-muted-foreground">
              Split a dinner, a taxi or the rent. Settle works out who owes whom.
            </p>
          </div>
        </div>
        <Button asChild>
          <Link to="/expenses/new">Add expense</Link>
        </Button>
      </Card>
    )
  }

  const { owe, owed } = totalsOf(friends)
  if (owe.length === 0 && owed.length === 0) {
    return (
      <div className="flex items-center gap-3.5 rounded-card bg-owed-surface p-[18px] ring-1 ring-owed-border">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-owed text-owed">
          <CheckIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-[17px] font-semibold">You are all settled up</h2>
          <p className="text-sm text-muted-foreground">Nobody owes anything right now.</p>
        </div>
      </div>
    )
  }

  const side = (label: string, color: string, totals: typeof owe) => (
    <div className="flex min-w-0 flex-col gap-1 not-first:border-l not-first:pl-4">
      <span className={`text-[13px] ${color}`}>{label}</span>
      {totals.length === 0 && <span className="text-[15px] text-subtle-foreground">Nothing</span>}
      {totals.map(({ currency, amount }, index) => (
        <span
          key={currency}
          className={`font-semibold tabular-nums [overflow-wrap:anywhere] ${color} ${index === 0 && formatMoney(amount, currency).length <= 12 ? "text-[22px] leading-tight tracking-[-0.01em]" : "text-[15px]"}`}
        >
          {formatMoney(amount, currency)}
        </span>
      ))}
    </div>
  )
  return (
    <Card className="grid grid-cols-2 gap-4 p-[18px]">
      {side("You owe", "text-owe", owe)}
      {side("You are owed", "text-owed", owed)}
    </Card>
  )
}
