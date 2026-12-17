import { ChevronRightIcon, CircleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"

export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex gap-1.5 text-[13px] leading-normal text-destructive tabular-nums"
    >
      <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** A row in a card that opens a list of choices. */
export function ChoiceRow({
  label,
  onClick,
  problem,
  children,
}: {
  label: string
  onClick: () => void
  problem?: string | null
  children: ReactNode
}) {
  return (
    <li className="py-1">
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-12 w-full items-center gap-3 rounded-lg text-left text-[15px]"
      >
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className="ml-auto flex min-w-0 items-center gap-2 text-right font-medium">
          {children}
        </span>
        <ChevronRightIcon className="-ml-1 size-[18px] shrink-0 text-subtle-foreground" />
      </button>
      {problem && (
        <div className="pb-2">
          <Problem>{problem}</Problem>
        </div>
      )}
    </li>
  )
}

export function DateRow({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <li className="py-1">
      <label className="flex min-h-12 items-center justify-between gap-3 text-[15px]">
        <span className="text-muted-foreground">Date</span>
        <input
          type="date"
          required
          value={value}
          // Clearing the field gives an empty text, which is not a date.
          onChange={(event) => event.target.value !== "" && onChange(event.target.value)}
          className="min-h-11 rounded-lg bg-transparent text-right font-medium tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-ring"
        />
      </label>
    </li>
  )
}
