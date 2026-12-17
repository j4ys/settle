import { type Expense, ExpenseId, type ExpenseInput, type Person } from "@settle/domain"
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { Effect } from "effect"
import { RotateCwIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Card } from "@/components/Card"
import { DeleteExpense } from "@/components/DeleteExpense"
import { ExpenseForm, type Place } from "@/components/ExpenseForm"
import { Page } from "@/components/Page"
import { NotFound } from "@/components/StatusPages"
import { Button } from "@/components/ui/button"
import {
  api,
  categoryPicksQuery,
  expenseQuery,
  groupQuery,
  idFrom,
  meQuery,
  tagOf,
  useMe,
} from "@/lib/api"

export const Route = createFileRoute("/_app/expenses/$expenseId/edit")({
  loader: async ({ context: { queryClient }, params }) => {
    const expenseId = idFrom(ExpenseId, params.expenseId)
    // Always start from the newest version, or saving would be refused.
    const [expense, me] = await Promise.all([
      queryClient.fetchQuery(expenseQuery(expenseId)),
      queryClient.ensureQueryData(meQuery),
      queryClient.ensureQueryData(categoryPicksQuery),
    ])
    if (expense === null) return null
    if (expense.createdBy !== me?.id || expense.leftGroup.length > 0) {
      throw redirect({ to: "/expenses/$expenseId", params: { expenseId }, replace: true })
    }
    const group =
      expense.group === null
        ? null
        : await queryClient.ensureQueryData(groupQuery(expense.group.id))
    return { expense, members: group?.members.map((member) => member.person) ?? [] }
  },
  component: EditExpensePage,
})

function EditExpensePage() {
  const data = Route.useLoaderData()
  if (data === null) return <NotFound />
  return <EditExpense key={data.expense.id} start={data.expense} members={data.members} />
}

function EditExpense({ start, members }: { start: Expense; members: ReadonlyArray<Person> }) {
  const queryClient = useQueryClient()
  // The version in the form. It stays the same while you type, even if the
  // expense is refetched, so that other changes are noticed when you save.
  const [expense, setExpense] = useState(start)
  const { data: latest } = useSuspenseQuery(expenseQuery(start.id))
  const me = useMe()
  const navigate = Route.useNavigate()

  const save = useMutation({
    mutationFn: (input: ExpenseInput) =>
      Effect.runPromise(
        api.expenses.update({
          params: { id: expense.id },
          payload: { ...input, version: expense.version },
        }),
      ),
    onSuccess: async (updated) => {
      queryClient.setQueryData(expenseQuery(updated.id).queryKey, updated)
      await navigate({
        to: "/expenses/$expenseId",
        params: { expenseId: updated.id },
        replace: true,
        ignoreBlocker: true,
      })
      toast.success("Expense updated")
    },
  })
  const loadLatest = useMutation({
    mutationFn: () => queryClient.fetchQuery(expenseQuery(expense.id)),
    onSuccess: (newest) => {
      save.reset()
      if (newest !== null) setExpense(newest)
    },
  })

  if (latest === null) return <NotFound />

  // New members can be added, and nobody who already takes part is missing.
  const everyone = new Map([...expense.people, ...members].map((person) => [person.id, person]))
  everyone.delete(me.id)
  const people = [me, ...everyone.values()]
  const [friend] = everyone.values()
  const place: Place =
    expense.group === null && friend !== undefined
      ? {
          key: friend.id,
          name: friend.name,
          place: { type: "friend", friendId: friend.id },
          people,
        }
      : {
          key: expense.group?.id ?? "",
          name: expense.group?.name ?? "",
          place: { type: "group", groupId: expense.group?.id as never },
          people,
        }

  return (
    <Page
      title="Edit expense"
      back={{
        label: "Expense",
        link: { to: "/expenses/$expenseId", params: { expenseId: expense.id } },
      }}
    >
      <ExpenseForm
        key={expense.version}
        places={[]}
        startPlace={place}
        expense={expense}
        saving={save.isPending}
        saveLabel="Save changes"
        onSave={({ input }) => save.mutate(input)}
        notice={
          tagOf(save.error) === "ExpenseChanged" && (
            <Card role="alert" className="flex flex-col gap-3 p-[18px]">
              <div>
                <h2 className="text-[15px] font-semibold">
                  This expense was changed since you opened it
                </h2>
                <p className="mt-1 text-sm leading-normal text-muted-foreground">
                  Load the latest version to continue. What you entered here will be replaced.
                </p>
              </div>
              <Button
                variant="outline"
                pending={loadLatest.isPending}
                onClick={() => loadLatest.mutate()}
              >
                {!loadLatest.isPending && <RotateCwIcon />}
                Load the latest version
              </Button>
            </Card>
          )
        }
      >
        <DeleteExpense expense={expense} />
      </ExpenseForm>
    </Page>
  )
}
