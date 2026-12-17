import type { Expense, HistoryEntry, Payment, Person } from "@settle/domain"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { ListSection } from "@/components/Card"
import { ImpactText } from "@/components/HistoryList"
import { UserAvatar } from "@/components/UserAvatar"
import { useMe } from "@/lib/api"
import { formatDay } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

/** The latest additions with any friend and in any group. */
export function RecentActivity({ entries }: { entries: ReadonlyArray<HistoryEntry> }) {
  return (
    <ListSection title="Recent activity">
      {entries.map((entry) =>
        entry.type === "expense" ? (
          <ExpenseActivity key={entry.expense.id} expense={entry.expense} />
        ) : (
          <PaymentActivity key={entry.payment.id} payment={entry.payment} />
        ),
      )}
    </ListSection>
  )
}

const rowClasses = "flex min-h-17 items-center gap-3 py-2.5"

function Row({
  person,
  title,
  detail,
  children,
}: {
  person: Pick<Person, "id">
  title: ReactNode
  detail: string
  children: ReactNode
}) {
  return (
    <>
      <UserAvatar person={person} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] leading-snug [overflow-wrap:anywhere]">
          {title}
        </span>
        <span className="block truncate text-[13px] text-muted-foreground">{detail}</span>
      </span>
      {children}
    </>
  )
}

function ExpenseActivity({ expense }: { expense: Expense }) {
  const me = useMe()
  const { createdBy, group, people } = expense
  const isMine = createdBy === me.id
  const author = people.find((person) => person.id === createdBy)
  const friend = people.find((person) => person.id !== me.id)
  const place = group?.name ?? (isMine && friend ? `With ${firstName(friend.name)}` : "With you")
  return (
    <li>
      <Link to="/expenses/$expenseId" params={{ expenseId: expense.id }} className={rowClasses}>
        <Row
          person={{ id: createdBy }}
          title={
            <>
              {isMine ? "You" : firstName(author?.name ?? "Someone")} added{" "}
              <b className="font-semibold">{expense.description}</b>
            </>
          }
          detail={`${place} · ${formatDay(expense.spentOn)}`}
        >
          <ImpactText expense={expense} />
        </Row>
      </Link>
    </li>
  )
}

function PaymentActivity({ payment }: { payment: Payment }) {
  const me = useMe()
  const { from, to } = payment
  const name = (person: Person, you: string) => (person.id === me.id ? you : firstName(person.name))
  const row = (
    <Row
      person={from}
      title={
        <>
          {name(from, "You")} paid <b className="font-semibold">{name(to, "you")}</b>
        </>
      }
      detail={`Payment · ${formatDay(payment.paidOn)}`}
    >
      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
        {formatMoney(payment.amount, payment.currency)}
      </span>
    </Row>
  )
  return (
    <li>
      {from.id === me.id || to.id === me.id ? (
        <Link to="/payments/$paymentId" params={{ paymentId: payment.id }} className={rowClasses}>
          {row}
        </Link>
      ) : (
        <div className={rowClasses}>{row}</div>
      )}
    </li>
  )
}
