import type { Expense } from "@settle/domain"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Effect } from "effect"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { api, useMe } from "@/lib/api"

/** Where to go from an expense: its group, or the friend it is shared with. */
export const placeOfExpense = (expense: Expense, me: string) => {
  if (expense.group !== null) {
    return {
      label: expense.group.name,
      link: { to: "/groups/$groupId", params: { groupId: expense.group.id } },
    } as const
  }
  const friend = expense.people.find((person) => person.id !== me)
  return friend === undefined
    ? ({ label: "Friends", link: { to: "/friends" } } as const)
    : ({
        label: friend.name,
        link: { to: "/people/$userId", params: { userId: friend.id } },
      } as const)
}

export function DeleteExpense({ expense }: { expense: Expense }) {
  const me = useMe()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: () => Effect.runPromise(api.expenses.delete({ params: { id: expense.id } })),
    onSuccess: async () => {
      await navigate({ ...placeOfExpense(expense, me.id).link, replace: true, ignoreBlocker: true })
      toast.success("Expense deleted")
    },
  })
  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive-outline" pending={remove.isPending}>
          {!remove.isPending && <Trash2Icon />}
          Delete expense
        </Button>
      }
      title={`Delete “${expense.description}”?`}
      action={{ label: "Delete expense", onSelect: () => remove.mutate() }}
    >
      Balances will change for everyone in it.
    </ConfirmDialog>
  )
}
