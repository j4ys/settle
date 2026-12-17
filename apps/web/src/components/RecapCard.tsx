import type { GroupRecap } from "@settle/domain"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { Card } from "@/components/Card"
import { UserAvatar } from "@/components/UserAvatar"
import { useMe } from "@/lib/api"
import { formatDate, formatDay } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { firstName, listNames } from "@/lib/people"

const MAX_FACES = 6

/** What a group spent, its largest expense, and who paid most often. */
export function RecapCard({ recap, title }: { recap: GroupRecap; title: ReactNode }) {
  const me = useMe()
  const { people, firstDay, lastDay, totals, biggest, payers, expenses } = recap
  const person = (id: string) => people.find((candidate) => candidate.id === id)
  const nameOf = (id: string) => (id === me.id ? "you" : firstName(person(id)?.name ?? "someone"))
  const most = payers[0]?.times ?? 0
  const top = payers.filter(({ times }) => times === most)
  const faces = people.length > MAX_FACES ? people.slice(0, MAX_FACES - 1) : people
  const days =
    firstDay === lastDay
      ? formatDate(firstDay)
      : `${firstDay.slice(0, 4) === lastDay.slice(0, 4) ? formatDay(firstDay) : formatDate(firstDay)} to ${formatDate(lastDay)}`

  return (
    <Card className="flex flex-col gap-5 p-[18px]">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex -space-x-2">
          {faces.map((face) => (
            <UserAvatar key={face.id} person={face} size={56} className="ring-3 ring-card" />
          ))}
          {faces.length < people.length && (
            <span className="flex size-14 items-center justify-center rounded-full bg-muted text-sm font-semibold ring-3 ring-card">
              +{people.length - faces.length}
            </span>
          )}
        </span>
        <div>
          {title}
          <p className="text-[13px] text-muted-foreground">
            {days} · {expenses} {expenses === 1 ? "expense" : "expenses"}
          </p>
        </div>
      </div>
      <dl className="divide-y border-t text-[15px]">
        <Fact label="Total spent">
          {totals.map(({ currency, amount }) => (
            <span key={currency} className="block font-semibold tabular-nums">
              {formatMoney(amount, currency)}
            </span>
          ))}
        </Fact>
        <Fact label="Biggest expense">
          {biggest.map(({ id, description, currency, amount, paidBy }) => (
            <Link
              key={id}
              to="/expenses/$expenseId"
              params={{ expenseId: id }}
              className="block hover:underline"
            >
              <span className="block font-semibold [overflow-wrap:anywhere]">{description}</span>
              <span className="block text-[13px] text-muted-foreground tabular-nums">
                {formatMoney(amount, currency)}, paid by {nameOf(paidBy)}
              </span>
            </Link>
          ))}
        </Fact>
        <Fact label="Paid most often">
          <span>
            <span className="block font-semibold first-letter:uppercase">
              {listNames(top.map(({ userId }) => nameOf(userId)))}
            </span>
            <span className="block text-[13px] text-muted-foreground">
              {timesText(most)}
              {top.length > 1 && " each"}
            </span>
          </span>
        </Fact>
      </dl>
    </Card>
  )
}

export const timesText = (times: number): string =>
  times === 1 ? "Once" : times === 2 ? "Twice" : `${times} times`

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1.5 text-right">{children}</dd>
    </div>
  )
}
