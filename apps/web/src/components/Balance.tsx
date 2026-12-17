import type { Balance } from "@settle/domain"
import { CheckIcon } from "lucide-react"
import { formatMoney } from "@/lib/money"

const colorOf = (amount: number) => (amount < 0 ? "text-owe" : "text-owed")

/** A list that always reads the same, whatever currency the server sorted first. */
const inOrder = (balances: ReadonlyArray<Balance>) =>
  [...balances].sort((a, b) => b.amount - a.amount)

export function SettledUp() {
  return (
    <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
      <CheckIcon className="size-4" />
      Settled up
    </span>
  )
}

/**
 * Every balance at the end of a row. Colour is only a second cue: the words
 * always say the direction. Currencies are listed, never added together.
 */
export function BalanceSummary({
  balances,
  hasExpenses,
  owed = "Owes you",
}: {
  balances: ReadonlyArray<Balance>
  /** Tells "settled up" apart from "no expenses yet". */
  hasExpenses: boolean
  owed?: string
}) {
  const [first, ...others] = inOrder(balances)
  if (first === undefined) {
    return hasExpenses ? (
      <SettledUp />
    ) : (
      <span className="text-[13px] text-subtle-foreground">No expenses yet</span>
    )
  }
  const label = (amount: number) => (amount < 0 ? "You owe" : owed)
  if (others.length === 0) {
    return (
      <span className={`text-right tabular-nums ${colorOf(first.amount)}`}>
        <span className="block text-xs">{label(first.amount)}</span>
        <span className="block text-[15px] font-semibold">
          {formatMoney(first.amount, first.currency)}
        </span>
      </span>
    )
  }
  return (
    <span className="flex flex-col items-end gap-0.5 text-[13px] tabular-nums">
      {[first, ...others].map(({ currency, amount }) => (
        <span key={currency} className={colorOf(amount)}>
          {label(amount)} <b className="font-semibold">{formatMoney(amount, currency)}</b>
        </span>
      ))}
    </span>
  )
}

/** One line of text per currency, such as "You owe ₹4,533.34 in this group". */
export function BalanceLines({
  balances,
  owed = "Owes you",
  suffix = "",
}: {
  balances: ReadonlyArray<Balance>
  owed?: string
  suffix?: string
}) {
  return inOrder(balances).map(({ currency, amount }) => (
    <span key={currency} className={`block tabular-nums ${colorOf(amount)}`}>
      {amount < 0 ? "You owe" : owed}{" "}
      <b className="font-semibold">{formatMoney(amount, currency)}</b>
      {suffix}
    </span>
  ))
}

/** The large balance at the top of someone's page. */
export function BalanceHero({ balances }: { balances: ReadonlyArray<Balance> }) {
  return inOrder(balances).map(({ currency, amount }) => (
    <p key={currency} className={`text-center tabular-nums ${colorOf(amount)}`}>
      <span className="block text-sm">{amount < 0 ? "You owe" : "Owes you"}</span>
      <span
        className={`block font-semibold tracking-[-0.03em] ${balances.length > 1 ? "text-3xl" : "text-[40px] leading-tight"}`}
      >
        {formatMoney(amount, currency)}
      </span>
    </p>
  ))
}
