import { type Expense, ExpenseId, type Person } from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { InfoIcon, PencilIcon } from "lucide-react"
import { Card, ListSection } from "@/components/Card"
import { DeleteExpense, placeOfExpense } from "@/components/DeleteExpense"
import { Page } from "@/components/Page"
import { NotFound } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { expenseQuery, idFrom, useMe } from "@/lib/api"
import { categories } from "@/lib/categories"
import { formatDate } from "@/lib/dates"
import { impactOn } from "@/lib/expenses"
import { formatMoney } from "@/lib/money"
import { firstName, listNames } from "@/lib/people"
import { formatPercentage } from "@/lib/split"

export const Route = createFileRoute("/_app/expenses/$expenseId/")({
  loader: async ({ context, params }) => {
    const expenseId = idFrom(ExpenseId, params.expenseId)
    await context.queryClient.ensureQueryData(expenseQuery(expenseId))
    return { expenseId }
  },
  component: ExpensePage,
})

function ExpensePage() {
  const { expenseId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(expenseQuery(expenseId))
  return data === null ? <NotFound /> : <ExpenseDetail expense={data} />
}

const methods = {
  equal: "Split equally",
  percentage: "Split by percentage",
  custom: "Split by custom amounts",
}

function ExpenseDetail({ expense }: { expense: Expense }) {
  const me = useMe()
  const { group, shares, people, currency, leftGroup } = expense
  const person = (id: string) => people.find((candidate) => candidate.id === id)
  const nameOf = (id: string) => (id === me.id ? "You" : firstName(person(id)?.name ?? "Someone"))
  const isMine = expense.createdBy === me.id
  const canEdit = isMine && leftGroup.length === 0
  const leftOut = people.filter(({ id }) => !shares.some((share) => share.userId === id))
  // The payer is always among the people, even when they were not included.
  const gone = leftGroup.map(nameOf)

  return (
    <Page
      title="Expense"
      back={placeOfExpense(expense, me.id)}
      action={
        canEdit && (
          <Button asChild variant="ghost" size="sm" className="px-3 text-foreground">
            <Link to="/expenses/$expenseId/edit" params={{ expenseId: expense.id }}>
              <PencilIcon />
              Edit
            </Link>
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-5 pb-9">
        <Card className="flex flex-col items-center gap-1.5 px-5 py-6 text-center">
          <h2 className="text-[17px] font-medium [overflow-wrap:anywhere]">
            {expense.description}
          </h2>
          <p className="text-[40px] leading-tight font-semibold tracking-[-0.03em] tabular-nums [overflow-wrap:anywhere]">
            {formatMoney(expense.amount, currency)}
          </p>
          <p className="text-sm text-muted-foreground">
            {nameOf(expense.paidBy)} paid · {formatDate(expense.spentOn)}
          </p>
          <p className="text-sm text-muted-foreground">
            {group?.name ?? "One-to-one"} · {categories[expense.category].label}
          </p>
        </Card>

        <ImpactPanel expense={expense} />

        <ListSection title={methods[expense.splitMethod]}>
          {shares.map(({ userId, amount, basisPoints }) => {
            const member = person(userId)
            return (
              member && (
                <PersonShare
                  key={userId}
                  person={member}
                  isMe={userId === me.id}
                  hasLeft={leftGroup.includes(userId)}
                  detail={basisPoints === null ? null : formatPercentage(basisPoints)}
                >
                  <span className="text-[15px] font-medium tabular-nums">
                    {formatMoney(amount, currency)}
                  </span>
                </PersonShare>
              )
            )
          })}
          {leftOut.map((member) => (
            <PersonShare
              key={member.id}
              person={member}
              isMe={member.id === me.id}
              hasLeft={leftGroup.includes(member.id)}
              detail={null}
              dimmed
            >
              <span className="text-[13px] text-subtle-foreground">Left out</span>
            </PersonShare>
          ))}
        </ListSection>

        <div className="flex flex-col gap-1 text-center text-[13px] leading-normal text-muted-foreground">
          <p>Added by {isMine ? "you" : nameOf(expense.createdBy)}</p>
          {!isMine && <p>Only {nameOf(expense.createdBy)} can edit this.</p>}
          {isMine && !canEdit && (
            <p>{listNames(gone)} left the group, so this expense can no longer be changed.</p>
          )}
        </div>
        {canEdit && <DeleteExpense expense={expense} />}
      </div>
    </Page>
  )
}

function ImpactPanel({ expense }: { expense: Expense }) {
  const me = useMe()
  const impact = impactOn(me.id, expense)
  if (impact.type === "notInvolved" || impact.type === "ownCost") {
    return (
      <p className="flex items-center justify-center gap-2 rounded-card bg-muted px-4 py-3.5 text-sm text-muted-foreground">
        <InfoIcon className="size-4 shrink-0" />
        {impact.type === "ownCost"
          ? "This was only for you, so nobody owes anything."
          : "You are not part of this expense."}
      </p>
    )
  }
  const lent = impact.type === "lent"
  return (
    <p
      className={`flex items-center justify-between gap-3 rounded-card px-[18px] py-4 ring-1 ${lent ? "bg-owed-surface text-owed ring-owed-border" : "bg-card text-owe ring-border"}`}
    >
      <span className="text-[15px]">{lent ? "You lent" : "You borrowed"}</span>
      <b className="text-xl font-semibold tabular-nums">
        {formatMoney(impact.amount, expense.currency)}
      </b>
    </p>
  )
}

function PersonShare({
  person,
  isMe,
  hasLeft,
  detail,
  dimmed = false,
  children,
}: {
  person: Person
  isMe: boolean
  hasLeft: boolean
  detail: string | null
  dimmed?: boolean
  children: React.ReactNode
}) {
  const small = [detail, hasLeft ? "left the group" : null].filter((text) => text !== null)
  return (
    <li className="flex min-h-15 items-center gap-3 py-2">
      <UserAvatar person={person} size={36} className={dimmed ? "opacity-50" : ""} />
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate text-[15px] font-medium ${dimmed ? "text-muted-foreground" : ""}`}
        >
          {isMe ? "You" : person.name}
        </span>
        {small.length > 0 && (
          <span className="block text-[13px] text-muted-foreground">{small.join(" · ")}</span>
        )}
      </span>
      {children}
    </li>
  )
}
