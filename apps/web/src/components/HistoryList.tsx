import type { Expense, HistoryEntry, Payment } from "@settle/domain"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowLeftRightIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { errorMessage, type HistoryQuery, useMe } from "@/lib/api"
import { formatDay, formatMonth, formatShortMonth } from "@/lib/dates"
import { impactOn } from "@/lib/expenses"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

const dateOf = (entry: HistoryEntry) =>
  entry.type === "expense" ? entry.expense.spentOn : entry.payment.paidOn

/** Entries are already sorted, so the same month is always next to itself. */
const byMonth = (entries: ReadonlyArray<HistoryEntry>) => {
  const months: Array<{ month: string; entries: Array<HistoryEntry> }> = []
  for (const entry of entries) {
    const month = dateOf(entry).slice(0, 7)
    const last = months.at(-1)
    if (last?.month === month) last.entries.push(entry)
    else months.push({ month, entries: [entry] })
  }
  return months
}

/** Expenses and payments, newest first. */
export function HistoryList({ query, empty }: { query: HistoryQuery; empty: ReactNode }) {
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useSuspenseInfiniteQuery(query)
  const entries = data.pages.flatMap((page) => page.entries)
  if (entries.length === 0) return empty

  return (
    <div className="flex flex-col gap-5">
      {byMonth(entries).map(({ month, entries }) => (
        <section key={month}>
          <h3 className="mb-1 text-xs font-medium tracking-[0.06em] text-subtle-foreground uppercase">
            {formatMonth(`${month}-01`)}
          </h3>
          <ul className="flex flex-col">
            {entries.map((entry) =>
              entry.type === "expense" ? (
                <ExpenseRow key={entry.expense.id} expense={entry.expense} />
              ) : (
                <PaymentRow key={entry.payment.id} payment={entry.payment} />
              ),
            )}
          </ul>
        </section>
      ))}
      {hasNextPage && (
        <div className="flex flex-col items-center gap-2">
          {isFetchNextPageError && (
            <p role="alert" className="text-sm text-muted-foreground">
              {errorMessage(error)}
            </p>
          )}
          <Button
            variant="outline"
            size="sm"
            pending={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  )
}

const rowClasses = "-mx-2 flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2"

function ExpenseRow({ expense }: { expense: Expense }) {
  const me = useMe()
  const payer = expense.people.find((person) => person.id === expense.paidBy)
  return (
    <li>
      <Link
        to="/expenses/$expenseId"
        params={{ expenseId: expense.id }}
        className={`${rowClasses} hover:bg-muted`}
      >
        <DateTile date={expense.spentOn} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{expense.description}</span>
          <span className="block text-[13px] text-muted-foreground tabular-nums">
            {payer === undefined || payer.id === me.id ? "You" : firstName(payer.name)} paid{" "}
            {formatMoney(expense.amount, expense.currency)}
          </span>
        </span>
        <ImpactText expense={expense} />
      </Link>
    </li>
  )
}

export function DateTile({ date }: { date: string }) {
  return (
    <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-muted leading-none">
      <span className="text-[10px] font-medium text-muted-foreground uppercase">
        {formatShortMonth(date)}
      </span>
      <span className="mt-1 text-[15px] font-semibold tabular-nums">{Number(date.slice(8))}</span>
    </span>
  )
}

/** What an expense means for you, at the end of its row. */
export function ImpactText({ expense }: { expense: Expense }) {
  const me = useMe()
  const impact = impactOn(me.id, expense)
  if (impact.type === "notInvolved" || impact.type === "ownCost") {
    return (
      <span className="shrink-0 text-[13px] text-subtle-foreground">
        {impact.type === "ownCost" ? "Only for you" : "Not involved"}
      </span>
    )
  }
  const lent = impact.type === "lent"
  return (
    <span className={`shrink-0 text-right tabular-nums ${lent ? "text-owed" : "text-owe"}`}>
      <span className="block text-xs">{lent ? "You lent" : "You borrowed"}</span>
      <span className="block text-[15px] font-semibold">
        {formatMoney(impact.amount, expense.currency)}
      </span>
    </span>
  )
}

function PaymentRow({ payment }: { payment: Payment }) {
  const me = useMe()
  const { from, to } = payment
  const isMine = from.id === me.id || to.id === me.id
  const who = `${from.id === me.id ? "You" : firstName(from.name)} paid ${to.id === me.id ? "you" : firstName(to.name)}`
  const classes = `${rowClasses} my-1 border border-dashed`
  const content = (
    <>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full border text-muted-foreground">
        <ArrowLeftRightIcon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">Payment</span>
        <span className="block text-[13px] text-muted-foreground">
          {formatDay(payment.paidOn)} · {who}
          {payment.coversSeveralPlaces && " · Part of a larger payment"}
        </span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
        {formatMoney(payment.amount, payment.currency)}
      </span>
    </>
  )
  return (
    <li>
      {isMine ? (
        <Link
          to="/payments/$paymentId"
          params={{ paymentId: payment.id }}
          className={`${classes} hover:bg-muted`}
        >
          {content}
        </Link>
      ) : (
        <div className={classes}>{content}</div>
      )}
    </li>
  )
}
