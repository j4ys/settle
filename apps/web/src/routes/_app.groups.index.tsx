import { useSuspenseQueries } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { LayoutGridIcon, PlusIcon, UserPlusIcon } from "lucide-react"
import { BalanceSummary } from "@/components/Balance"
import { Card } from "@/components/Card"
import { EmptyState } from "@/components/Page"
import { TabPage } from "@/components/TabPage"
import { AvatarStack } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { friendsQuery, groupsQuery } from "@/lib/api"

export const Route = createFileRoute("/_app/groups/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupsQuery),
      context.queryClient.ensureQueryData(friendsQuery),
    ]),
  component: GroupsPage,
})

function GroupsPage() {
  const [{ data: groups }, { data: friends }] = useSuspenseQueries({
    queries: [groupsQuery, friendsQuery],
  })
  const hasFriends = friends.friends.length > 0

  return (
    <TabPage
      title="Groups"
      action={
        (hasFriends || groups.length > 0) && (
          <Button asChild variant="outline" size="sm">
            <Link to="/groups/new">
              <PlusIcon />
              New group
            </Link>
          </Button>
        )
      }
    >
      {groups.length > 0 && (
        <Card>
          <ul className="divide-y px-4 py-1">
            {groups.map(({ id, name, members, balances, hasExpenses }) => (
              <li key={id}>
                <Link
                  to="/groups/$groupId"
                  params={{ groupId: id }}
                  className="flex min-h-19 items-center gap-3 py-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="truncate text-[15px] font-medium">{name}</span>
                    <span className="sr-only">{members.length} members</span>
                    <AvatarStack people={members} on="card" />
                  </span>
                  <span className="shrink-0">
                    <BalanceSummary
                      balances={balances}
                      hasExpenses={hasExpenses}
                      owed="You are owed"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {groups.length === 0 &&
        (hasFriends ? (
          <EmptyState
            icon={<LayoutGridIcon />}
            title="No groups yet"
            actions={
              <Button asChild>
                <Link to="/groups/new">
                  <PlusIcon />
                  New group
                </Link>
              </Button>
            }
          >
            Use a group for a trip, a shared home or anything else you split with the same people.
          </EmptyState>
        ) : (
          <EmptyState
            icon={<LayoutGridIcon />}
            title="Add a friend first"
            actions={
              <Button asChild>
                <Link to="/add">
                  <UserPlusIcon />
                  Add friend
                </Link>
              </Button>
            }
          >
            Groups are made from your friends. Once you have one, you can start a group for a trip
            or a shared home.
          </EmptyState>
        ))}
    </TabPage>
  )
}
