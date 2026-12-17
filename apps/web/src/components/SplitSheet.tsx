import type { Currency, Person, SplitMethod, UserId } from "@settle/domain"
import { CheckIcon, InfoIcon } from "lucide-react"
import { useState } from "react"
import { CheckMark } from "@/components/CheckMark"
import { Problem } from "@/components/Field"
import { Segments } from "@/components/Segments"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { useMe } from "@/lib/api"
import { formatMoney, symbolOf } from "@/lib/money"
import { firstName, listNames } from "@/lib/people"
import { resolveSplit, type SplitDraft, withMethod } from "@/lib/split"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: SplitDraft
  onChange: (value: SplitDraft) => void
  people: ReadonlyArray<Person>
  paidBy: UserId
  expense: { readonly id: string; readonly amount: number; readonly currency: Currency }
}

/** Who is included, and how much each person pays. */
export function SplitSheet({ open, onOpenChange, ...props }: Props) {
  return open && <OpenSplitSheet key="open" onClose={() => onOpenChange(false)} {...props} />
}

/** Works on a copy, so closing it without Done changes nothing. */
function OpenSplitSheet({
  onClose,
  value,
  onChange,
  people,
  paidBy,
  expense,
}: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const me = useMe()
  const [draft, setDraft] = useState(value)
  const details = { ...expense, people: people.map((person) => person.id) }
  const result = resolveSplit(draft, details)
  const shareOf = (userId: UserId) => result.shares.find((share) => share.userId === userId)?.amount
  const nameOf = (person: Person) => (person.id === me.id ? "You" : person.name)

  const toggle = (userId: UserId) =>
    setDraft({
      ...draft,
      leftOut: draft.leftOut.includes(userId)
        ? draft.leftOut.filter((id) => id !== userId)
        : [...draft.leftOut, userId],
    })

  const field = draft.method === "percentage" ? "percentages" : "amounts"
  const symbol = draft.method === "percentage" ? "%" : symbolOf(expense.currency)
  const payerLeftOut = draft.leftOut.includes(paidBy)
  const payer = people.find((person) => person.id === paidBy)

  return (
    <Sheet
      open
      onOpenChange={(next) => next || onClose()}
      title="Split"
      top={
        <Segments<SplitMethod>
          strong
          label="How to split"
          value={draft.method}
          options={[
            { value: "equal", label: "Equally" },
            { value: "percentage", label: "By %" },
            { value: "custom", label: "Custom" },
          ]}
          onChange={(method) => setDraft(withMethod(draft, method, details))}
        />
      }
      footer={
        <>
          <div aria-live="polite" className="flex min-h-6 items-center text-sm tabular-nums">
            {result.problem === null ? (
              <Total draft={draft} shares={result.shares} currency={expense.currency} />
            ) : (
              <Problem>{result.problem}</Problem>
            )}
          </div>
          <Button
            size="lg"
            disabled={result.problem !== null}
            onClick={() => {
              onChange(draft)
              onClose()
            }}
          >
            Done
          </Button>
        </>
      }
    >
      <ul className="divide-y">
        {people.map((person) => {
          const included = !draft.leftOut.includes(person.id)
          const share = shareOf(person.id)
          return (
            <li key={person.id} className="flex min-h-16 items-center gap-3 py-2">
              <label
                htmlFor={`include-${person.id}`}
                className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-3"
              >
                <CheckMark
                  id={`include-${person.id}`}
                  checked={included}
                  onChange={() => toggle(person.id)}
                />
                <UserAvatar person={person} size={36} className={included ? "" : "opacity-50"} />
                <span className="min-w-0">
                  <span
                    className={`block truncate text-[15px] font-medium ${included ? "" : "text-muted-foreground"}`}
                  >
                    {nameOf(person)}
                  </span>
                  {!included && (
                    <span className="block text-[13px] text-subtle-foreground">
                      Left out · tap to add
                    </span>
                  )}
                  {included && draft.method === "percentage" && share !== undefined && (
                    <span className="block text-[13px] text-muted-foreground tabular-nums">
                      {formatMoney(share, expense.currency)}
                    </span>
                  )}
                </span>
              </label>
              {included && draft.method === "equal" && (
                <span className="text-[15px] font-medium tabular-nums">
                  {formatMoney(share ?? 0, expense.currency)}
                </span>
              )}
              {included && draft.method !== "equal" && (
                <span className="relative shrink-0">
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm text-muted-foreground ${draft.method === "percentage" ? "right-3" : "left-3"}`}
                  >
                    {symbol}
                  </span>
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-label={`${draft.method === "percentage" ? "Percentage" : "Amount"} for ${nameOf(person)}`}
                    className={`h-11 rounded-xl text-right text-[15px] tabular-nums ${draft.method === "percentage" ? "w-24 pr-8 pl-3" : "w-34 pr-3"}`}
                    style={
                      draft.method === "custom"
                        ? { paddingLeft: `calc(${symbol.length}ch + 1.25rem)` }
                        : undefined
                    }
                    value={draft[field][person.id] ?? ""}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        [field]: { ...draft[field], [person.id]: event.target.value },
                      })
                    }
                  />
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <Remainder
        draft={draft}
        shares={result.shares}
        expense={expense}
        nameOf={(userId) => {
          const person = people.find(({ id }) => id === userId)
          return person === undefined || userId === me.id ? "you" : firstName(person.name)
        }}
      />
      {payerLeftOut && payer !== undefined && result.problem === null && (
        <Explanation>
          {payer.id === me.id
            ? "You paid but are not included, so you get all of it back."
            : `${firstName(payer.name)} paid but is not included, so they get all of it back.`}
        </Explanation>
      )}
    </Sheet>
  )
}

function Explanation({ children }: { children: string }) {
  return (
    <p className="mt-3 flex gap-2 text-[13px] leading-normal text-muted-foreground">
      <InfoIcon className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  )
}

type Shares = ReturnType<typeof resolveSplit>["shares"]

function Total({
  draft,
  shares,
  currency,
}: {
  draft: SplitDraft
  shares: Shares
  currency: Currency
}) {
  const smallest = Math.min(...shares.map((share) => share.amount))
  return (
    <span className="flex flex-1 items-center justify-between gap-3">
      <span className="flex items-center gap-1.5 font-medium text-owed">
        <CheckIcon className="size-4" />
        Adds up
      </span>
      <span className="text-muted-foreground">
        {draft.method === "equal"
          ? `${formatMoney(smallest, currency)} per person`
          : `${shares.length} ${shares.length === 1 ? "person" : "people"}`}
      </span>
    </span>
  )
}

/** ₹4,000.00 between 3 people leaves one paisa over, which someone has to pay. */
function Remainder({
  draft,
  shares,
  expense,
  nameOf,
}: {
  draft: SplitDraft
  shares: Shares
  expense: Props["expense"]
  nameOf: (userId: UserId) => string
}) {
  if (draft.method !== "equal" || shares.length === 0) return null
  const smallest = Math.min(...shares.map((share) => share.amount))
  const paysMore = shares.filter((share) => share.amount > smallest)
  if (paysMore.length === 0) return null

  // "You" reads best first. Long lists of names do not help anyone.
  const names = paysMore
    .map((share) => nameOf(share.userId))
    .sort((a, b) => +(b === "you") - +(a === "you"))
  const one = names.length === 1 && names[0] !== "you"
  const who = names.length > 3 ? `${names.length} people` : listNames(names)
  return (
    <Explanation>
      {`${formatMoney(expense.amount, expense.currency)} doesn’t divide evenly by ${shares.length}, so ${who} ${one ? "pays" : "pay"} ${formatMoney(1, expense.currency)} more.`}
    </Explanation>
  )
}
