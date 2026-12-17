import {
  type Balance,
  type Debt,
  type GroupDetail,
  GroupId,
  type Person,
  type UserId,
} from "@settle/domain"
import { useMutation, useSuspenseQueries } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Array as Arr, Effect } from "effect"
import { EllipsisIcon, LogOutIcon, UserMinusIcon, UserPlusIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { AddFriendButton } from "@/components/AddFriendButton"
import { ListSection } from "@/components/Card"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { EmptyState, Page } from "@/components/Page"
import { PeoplePicker } from "@/components/PeoplePicker"
import { NotFound } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet } from "@/components/ui/sheet"
import { api, friendsQuery, groupQuery, idFrom, useMe } from "@/lib/api"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/groups/$groupId/members")({
  loader: async ({ context, params }) => {
    const groupId = idFrom(GroupId, params.groupId)
    await Promise.all([
      context.queryClient.ensureQueryData(groupQuery(groupId)),
      context.queryClient.ensureQueryData(friendsQuery),
    ])
    return { groupId }
  },
  component: MembersPage,
})

function MembersPage() {
  const { groupId } = Route.useLoaderData()
  const [{ data: group }, { data: friends }] = useSuspenseQueries({
    queries: [groupQuery(groupId), friendsQuery],
  })
  return group === null ? (
    <NotFound />
  ) : (
    <Members group={group} friends={friends.friends.map((friend) => friend.person)} />
  )
}

/** What a member owes (negative) or is owed, over everyone in the group. */
const netOf = (userId: UserId, debts: ReadonlyArray<Debt>): ReadonlyArray<Balance> => {
  const net = new Map<Balance["currency"], number>()
  for (const { debtor, creditor, currency, amount } of debts) {
    const change = creditor === userId ? amount : debtor === userId ? -amount : 0
    net.set(currency, (net.get(currency) ?? 0) + change)
  }
  return [...net]
    .filter(([, amount]) => amount !== 0)
    .map(([currency, amount]) => ({ currency, amount }))
}

function Members({ group, friends }: { group: GroupDetail; friends: ReadonlyArray<Person> }) {
  const me = useMe()
  const navigate = Route.useNavigate()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Person | null>(null)

  const remove = useMutation({
    mutationFn: (person: Person) =>
      Effect.runPromise(api.groups.removeMember({ params: { id: group.id, userId: person.id } })),
    onSuccess: async (_, person) => {
      if (person.id !== me.id) {
        toast.success(`${firstName(person.name)} was removed`)
        return
      }
      await navigate({ to: "/groups" })
      toast.success(`You left ${group.name}`)
    },
  })

  return (
    <Page
      title="Members"
      back={{
        label: group.name,
        link: { to: "/groups/$groupId", params: { groupId: group.id } },
      }}
      action={
        <Button variant="ghost" size="icon" aria-label="Add people" onClick={() => setAdding(true)}>
          <UserPlusIcon className="size-5" />
        </Button>
      }
    >
      <div className="flex flex-col gap-5 pb-9">
        <ListSection title={group.name}>
          {group.members.map(({ person, relationship }) => {
            const isMe = person.id === me.id
            return (
              <li key={person.id} className="flex min-h-17 items-center gap-3 py-2.5">
                <UserAvatar person={person} />
                <div className="min-w-0 flex-1">
                  {isMe ? (
                    <p className="truncate text-[15px] font-medium">You</p>
                  ) : (
                    <Link
                      to="/people/$userId"
                      params={{ userId: person.id }}
                      className="block truncate text-[15px] font-medium"
                    >
                      {person.name}
                    </Link>
                  )}
                  <MemberBalance balances={netOf(person.id, group.debts)} isMe={isMe} />
                </div>
                {!isMe && <AddFriendButton person={person} relationship={relationship} />}
                {!isMe && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`More for ${person.name}`}
                        className="-mr-3"
                        disabled={remove.isPending}
                      >
                        <EllipsisIcon className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(person)}>
                        <UserMinusIcon />
                        Remove from group
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            )
          })}
        </ListSection>
        <Button variant="outline" onClick={() => setAdding(true)}>
          <UserPlusIcon />
          Add people
        </Button>
        <Button
          variant="destructive-ghost"
          pending={remove.isPending && remove.variables.id === me.id}
          onClick={() => setRemoving(me)}
        >
          <LogOutIcon />
          Leave group
        </Button>
      </div>

      <AddPeople group={group} friends={friends} open={adding} onOpenChange={setAdding} />
      {removing !== null && (
        <RemoveDialog
          group={group}
          person={removing}
          onClose={() => setRemoving(null)}
          onRemove={() => remove.mutate(removing)}
        />
      )}
    </Page>
  )
}

function MemberBalance({ balances, isMe }: { balances: ReadonlyArray<Balance>; isMe: boolean }) {
  if (balances.length === 0) {
    return <p className="text-[13px] text-subtle-foreground">Settled up</p>
  }
  return balances.map(({ currency, amount }) => (
    <p key={currency} className="text-[13px] text-muted-foreground tabular-nums">
      {amount < 0 ? (isMe ? "You owe" : "Owes") : isMe ? "You are owed" : "Is owed"}{" "}
      {formatMoney(amount, currency)}
    </p>
  ))
}

/** Nobody can go while they owe or are owed, so this says what is still open. */
function RemoveDialog({
  group,
  person,
  onClose,
  onRemove,
}: {
  group: GroupDetail
  person: Person
  onClose: () => void
  onRemove: () => void
}) {
  const me = useMe()
  const isMe = person.id === me.id
  const open = group.debts.filter(
    (debt) => debt.debtor === person.id || debt.creditor === person.id,
  )
  const nameOf = (userId: UserId) =>
    firstName(group.members.find((member) => member.person.id === userId)?.person.name ?? "Someone")
  const name = firstName(person.name)
  const control = { open: true, onOpenChange: (next: boolean) => next || onClose() }

  if (open.length > 0) {
    return (
      <ConfirmDialog
        {...control}
        title={isMe ? "Settle up before you leave" : `You cannot remove ${name} yet`}
      >
        {isMe ? "Still open in this group:" : `${name} has to settle up in this group first:`}
        <ul className="mt-2 flex flex-col gap-1 text-foreground tabular-nums">
          {open.map(({ debtor, creditor, currency, amount }) => (
            <li key={`${debtor}${creditor}${currency}`}>
              {debtor === me.id ? "You owe" : `${nameOf(debtor)} owes`}{" "}
              {creditor === me.id ? "you" : nameOf(creditor)}{" "}
              <b className="font-semibold">{formatMoney(amount, currency)}</b>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    )
  }
  return (
    <ConfirmDialog
      {...control}
      title={isMe ? `Leave ${group.name}?` : `Remove ${name} from ${group.name}?`}
      action={{ label: isMe ? "Leave group" : "Remove", onSelect: onRemove }}
    >
      {isMe ? "A member can add you again." : "Any member can add them again."}
    </ConfirmDialog>
  )
}

function AddPeople({
  group,
  friends,
  open,
  onOpenChange,
}: {
  group: GroupDetail
  friends: ReadonlyArray<Person>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [selected, setSelected] = useState<ReadonlyArray<UserId>>([])
  const members = group.members.map((member) => member.person.id)
  const change = (next: boolean) => {
    setSelected([])
    onOpenChange(next)
  }
  const add = useMutation({
    mutationFn: (selected: Arr.NonEmptyReadonlyArray<UserId>) =>
      Effect.runPromise(
        api.groups.addMembers({ params: { id: group.id }, payload: { members: selected } }),
      ),
    onSuccess: (_, selected) => {
      change(false)
      toast.success(selected.length === 1 ? "1 person added" : `${selected.length} people added`)
    },
  })

  if (friends.every((friend) => members.includes(friend.id))) {
    return (
      <Sheet open={open} onOpenChange={change} title="Add people">
        <div className="pb-4">
          <EmptyState
            icon={<UserPlusIcon />}
            title={friends.length === 0 ? "No friends yet" : "All your friends are already here"}
            actions={
              <Button asChild>
                <Link to="/add">Invite a friend</Link>
              </Button>
            }
          >
            To add someone else, become friends with them first.
          </EmptyState>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title="Add people"
      footer={
        <Button
          size="lg"
          disabled={selected.length === 0}
          pending={add.isPending}
          onClick={() => Arr.isReadonlyArrayNonEmpty(selected) && add.mutate(selected)}
        >
          {selected.length === 0 ? "Add" : `Add ${selected.length}`}
        </Button>
      }
    >
      <PeoplePicker people={friends} members={members} selected={selected} onChange={setSelected} />
    </Sheet>
  )
}
