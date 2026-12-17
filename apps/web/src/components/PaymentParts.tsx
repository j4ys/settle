import type { Currency, Person } from "@settle/domain"
import { ArrowRightIcon } from "lucide-react"
import { UserAvatar } from "@/components/UserAvatar"
import { formatMoney } from "@/lib/money"

export function FromTo({ from, to }: { from: Person; to: Person }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <UserAvatar person={from} size={64} />
      <ArrowRightIcon className="size-6 text-muted-foreground" />
      <UserAvatar person={to} size={64} />
    </div>
  )
}

/** How one payment is divided between places. */
export function PaymentParts({
  parts,
  currency,
  payer,
  receiver,
  total,
}: {
  parts: ReadonlyArray<{ readonly name: string; readonly amount: number }>
  currency: Currency
  /** As in "You owed" or "Ben owed". */
  payer: string
  receiver: string
  total: number
}) {
  return (
    <div className="flex flex-col gap-2.5 text-sm tabular-nums">
      <ul className="flex flex-col gap-2.5">
        {[...parts]
          .sort((a, b) => b.amount - a.amount)
          .map(({ name, amount }) => (
            <li key={name} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                <span className="text-[13px] text-muted-foreground">
                  {amount < 0
                    ? `${receiver} owed ${payer.toLowerCase() === "you" ? "you" : payer}, so it is taken off`
                    : `${payer} owed`}
                </span>
              </span>
              <span className={`shrink-0 font-medium ${amount < 0 ? "text-muted-foreground" : ""}`}>
                {/* The words beside it say the same as the minus. */}
                {amount < 0 && "− "}
                {formatMoney(amount, currency)}
              </span>
            </li>
          ))}
      </ul>
      <div className="flex justify-between gap-3 border-t pt-2.5 font-semibold">
        <span>Payment</span>
        <span>{formatMoney(total, currency)}</span>
      </div>
    </div>
  )
}
