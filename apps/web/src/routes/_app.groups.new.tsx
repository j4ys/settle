import { GroupId, type UserId } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import { UserPlusIcon, XIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { Card, SectionTitle } from "@/components/Card"
import { EmptyState, Page, PageFooter } from "@/components/Page"
import { PeoplePicker } from "@/components/PeoplePicker"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, friendsQuery } from "@/lib/api"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/groups/new")({
  loader: ({ context }) => context.queryClient.ensureQueryData(friendsQuery),
  component: NewGroupPage,
})

function NewGroupPage() {
  const navigate = Route.useNavigate()
  const { data } = useSuspenseQuery(friendsQuery)
  const friends = data.friends.map((friend) => friend.person)
  const [id] = useState(() => GroupId.make(crypto.randomUUID()))
  const [name, setName] = useState("")
  const [nameMissing, setNameMissing] = useState(false)
  const [members, setMembers] = useState<ReadonlyArray<UserId>>([])

  const create = useMutation({
    mutationFn: () =>
      Effect.runPromise(api.groups.create({ payload: { id, name: name.trim(), members } })),
    onSuccess: async () => {
      await navigate({ to: "/groups/$groupId", params: { groupId: id }, replace: true })
      toast.success("Group created")
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim() === "") setNameMissing(true)
    else create.mutate()
  }

  return (
    <Page title="New group" back={{ label: "Groups", link: { to: "/groups" } }}>
      {friends.length === 0 ? (
        <EmptyState
          icon={<UserPlusIcon />}
          title="Add a friend first"
          actions={
            <Button asChild>
              <Link to="/add">Add friend</Link>
            </Button>
          }
        >
          You choose the members of a group from your friends.
        </EmptyState>
      ) : (
        <form onSubmit={submit} className="flex flex-1 flex-col md:flex-none">
          <div className="flex flex-col gap-6 pb-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="group-name">Group name</Label>
              <Input
                id="group-name"
                placeholder="Goa trip"
                autoComplete="off"
                maxLength={100}
                value={name}
                aria-invalid={nameMissing}
                aria-describedby={nameMissing ? "group-name-problem" : undefined}
                onChange={(event) => {
                  setName(event.target.value)
                  setNameMissing(false)
                }}
              />
              {nameMissing && (
                <p id="group-name-problem" role="alert" className="text-[13px] text-destructive">
                  Give the group a name.
                </p>
              )}
            </div>
            <section className="flex flex-col gap-2.5">
              <SectionTitle>Members</SectionTitle>
              {members.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {friends
                    .filter((person) => members.includes(person.id))
                    .map((person) => (
                      <li key={person.id}>
                        <button
                          type="button"
                          aria-label={`Remove ${person.name}`}
                          className="flex h-11 items-center gap-2 rounded-full bg-muted pr-3 pl-1.5 text-sm font-medium"
                          onClick={() => setMembers(members.filter((id) => id !== person.id))}
                        >
                          <UserAvatar person={person} size={32} />
                          {firstName(person.name)}
                          <XIcon className="size-4 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                </ul>
              )}
              <Card className="p-4 pb-1">
                <PeoplePicker people={friends} selected={members} onChange={setMembers} />
              </Card>
              <p className="text-[13px] leading-normal text-subtle-foreground">
                Friends join straight away. You can add more people later.
              </p>
            </section>
          </div>
          <PageFooter>
            <Button
              type="submit"
              size="lg"
              disabled={name.trim() === "" && members.length === 0}
              pending={create.isPending}
            >
              {create.isPending ? "Creating…" : "Create group"}
            </Button>
          </PageFooter>
        </form>
      )}
    </Page>
  )
}
