import {
  type ExpenseId,
  type ExpenseInput,
  type ExpensePlace,
  GroupId,
  UserId,
} from "@settle/domain"
import { useMutation, useSuspenseQueries } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option, Schema } from "effect"
import { UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { ExpenseForm, type Place } from "@/components/ExpenseForm"
import { EmptyState, Page } from "@/components/Page"
import { Button } from "@/components/ui/button"
import { api, categoryPicksQuery, friendsQuery, groupsQuery, useMe } from "@/lib/api"
import { isSaved } from "@/lib/expenses"

const decode = <S extends Schema.ConstraintDecoder<unknown>>(schema: S, value: unknown) =>
  Option.getOrUndefined(Schema.decodeUnknownOption(schema)(value)) as S["Type"] | undefined

/** Where it belongs can already be filled in, from a friend's or a group's page. */
export const Route = createFileRoute("/_app/expenses/new")({
  validateSearch: (search: Record<string, unknown>): { friend?: UserId; group?: GroupId } => {
    const friend = decode(UserId, search.friend)
    const group = decode(GroupId, search.group)
    return group !== undefined ? { group } : friend !== undefined ? { friend } : {}
  },
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(friendsQuery),
      context.queryClient.ensureQueryData(groupsQuery),
      context.queryClient.ensureQueryData(categoryPicksQuery),
    ]),
  component: NewExpensePage,
})

const pageOf = (place: ExpensePlace) =>
  place.type === "friend"
    ? ({ to: "/people/$userId", params: { userId: place.friendId } } as const)
    : ({ to: "/groups/$groupId", params: { groupId: place.groupId } } as const)

interface Save {
  readonly id: ExpenseId
  readonly place: ExpensePlace
  readonly input: ExpenseInput
}

function NewExpensePage() {
  const me = useMe()
  const navigate = Route.useNavigate()
  const search = Route.useSearch()
  const [{ data: overview }, { data: groups }] = useSuspenseQueries({
    queries: [friendsQuery, groupsQuery],
  })

  const places: ReadonlyArray<Place> = [
    ...overview.friends.map(({ person }) => ({
      key: person.id,
      name: person.name,
      place: { type: "friend", friendId: person.id } as const,
      people: [me, person],
    })),
    ...groups.map(({ id, name, members }) => ({
      key: id,
      name,
      place: { type: "group", groupId: id } as const,
      people: [me, ...members.filter((member) => member.id !== me.id)],
    })),
  ]
  const start = places.find((place) => place.key === (search.group ?? search.friend)) ?? null

  const save = useMutation({
    mutationFn: ({ id, place, input }: Save) =>
      Effect.runPromise(
        api.expenses.create({ payload: { id, place, ...input } }).pipe(
          // An earlier try may have been saved although its answer got lost. If
          // something was changed since then, the changes still have to be saved.
          Effect.flatMap((expense) =>
            isSaved(expense, input)
              ? Effect.succeed(expense)
              : api.expenses.update({
                  params: { id },
                  payload: { ...input, version: expense.version },
                }),
          ),
        ),
      ),
    onSuccess: async (_, { place }) => {
      await navigate({ ...pageOf(place), replace: true, ignoreBlocker: true })
      toast.success("Expense added")
    },
  })

  return (
    <Page
      title="Add expense"
      back={
        start === null
          ? { label: "Home", link: { to: "/" } }
          : { label: start.name, link: pageOf(start.place) }
      }
    >
      {places.length === 0 ? (
        <EmptyState
          icon={<UserPlusIcon />}
          title="Add a friend first"
          actions={
            <Button asChild>
              <Link to="/add">Add friend</Link>
            </Button>
          }
        >
          You share expenses with friends and groups. Add someone, then come back here.
        </EmptyState>
      ) : (
        <ExpenseForm
          places={places}
          startPlace={start}
          saving={save.isPending}
          saveLabel="Save expense"
          onSave={(values) => save.mutate(values)}
        />
      )}
    </Page>
  )
}
