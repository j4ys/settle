import type { Balance } from "@settle/domain"
import { Link } from "@tanstack/react-router"
import { CheckIcon, PlusIcon } from "lucide-react"
import { Card } from "@/components/Card"
import { Button } from "@/components/ui/button"
import { formatMoney, totalsOf } from "@/lib/money"

/** Small enough for half a narrow phone. Only amounts near a billion break in two. */
function sizeOf({ length }: string, first: boolean) {
  if (length > 14) return first ? "text-[13px] sm:text-[22px]" : "text-[13px] sm:text-[15px]"
  if (!first) return "text-[15px]"
  return `leading-tight tracking-[-0.01em] sm:text-[22px] ${length <= 9 ? "text-[22px]" : length <= 12 ? "text-[17px]" : "text-[15px]"}`
}

/** Everything you owe and are owed, or what to do when there is nothing yet. */
export function Totals({
  balances,
  hasExpenses,
}: {
  balances: ReadonlyArray<Balance>
  hasExpenses: boolean
}) {
  if (!hasExpenses) {
    return (
      <Card className="flex flex-col gap-4 p-[18px]">
        <div className="flex gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-muted">
            <PlusIcon className="size-5" />
          </span>
          <div>
            <h2 className="text-[17px] font-semibold">Add your first expense</h2>
            <p className="mt-0.5 text-sm leading-normal text-muted-foreground">
              Split a dinner, a taxi or the rent. Settle works out who owes whom.
            </p>
          </div>
        </div>
        <Button asChild>
          <Link to="/expenses/new">Add expense</Link>
        </Button>
      </Card>
    )
  }

  const { owe, owed } = totalsOf([{ balances }])
  if (owe.length === 0 && owed.length === 0) {
    return (
      <div className="flex items-center gap-3.5 rounded-card bg-owed-surface p-[18px] ring-1 ring-owed-border">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-owed text-owed">
          <CheckIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-[17px] font-semibold">You are all settled up</h2>
          <p className="text-sm text-muted-foreground">Nobody owes anything right now.</p>
        </div>
      </div>
    )
  }

  const side = (label: string, color: string, totals: typeof owe) => (
    <div className="flex min-w-0 flex-col gap-1 not-first:border-l not-first:pl-4">
      <span className={`text-[13px] ${color}`}>{label}</span>
      {totals.length === 0 && <span className="text-[15px] text-subtle-foreground">Nothing</span>}
      {totals.map(({ currency, amount }, index) => {
        const text = formatMoney(amount, currency)
        return (
          <span
            key={currency}
            className={`font-semibold tabular-nums [overflow-wrap:anywhere] ${color} ${sizeOf(text, index === 0)}`}
          >
            {text}
          </span>
        )
      })}
    </div>
  )
  return (
    <Card className="grid grid-cols-2 gap-4 p-[18px]">
      {side("You owe", "text-owe", owe)}
      {side("You are owed", "text-owed", owed)}
    </Card>
  )
}
