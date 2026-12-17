import type { Category, Currency, Spending } from "@settle/domain"
import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronDownIcon, ChevronRightIcon, UserIcon, UsersIcon } from "lucide-react"
import { useState } from "react"
import { Card, SectionTitle } from "@/components/Card"
import { CategoryIcon } from "@/components/CategoryIcon"
import { PickerSheet } from "@/components/PickerSheet"
import { Segments } from "@/components/Segments"
import { categories } from "@/lib/categories"
import { formatMonth, formatMonthName, formatShortMonth, monthsUntil } from "@/lib/dates"
import { formatMoney, nameOfCurrency } from "@/lib/money"
import {
  byCategory,
  byPlace,
  currenciesOf,
  type Part,
  type PlaceFilter,
  sumOf,
} from "@/lib/spending"

const MONTHS = 6

/** What is selected. It is part of the address, so going back finds it again. */
export interface SpendingView {
  readonly month?: string
  readonly currency?: Currency
  readonly by?: "place"
}

/** Your own share of everything: by month, and for one month by category or group. */
export function SpendingCard({
  spending,
  today,
  view,
  onChange,
}: {
  spending: ReadonlyArray<Spending>
  today: string
  view: SpendingView
  onChange: (view: SpendingView) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const currencies = currenciesOf(spending)
  const currency =
    view.currency !== undefined && currencies.includes(view.currency)
      ? view.currency
      : currencies[0]
  if (currency === undefined) return null

  // One month more than the chart shows, to compare the first one with.
  const months = monthsUntil(today, MONTHS + 1)
  const shown = months.slice(1)
  const thisMonth = shown[MONTHS - 1] as string
  const month = view.month !== undefined && shown.includes(view.month) ? view.month : thisMonth
  const rowsIn = (one: string | undefined) =>
    spending.filter((row) => row.month === one && row.currency === currency)
  const rows = rowsIn(month)
  const count = rows.reduce((sum, { expenses }) => sum + expenses, 0)
  const total = sumOf(rows)
  const before = months[months.indexOf(month) - 1] as string

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex min-h-9 items-center justify-between">
        <SectionTitle>Your spending</SectionTitle>
        {currencies.length > 1 && (
          <button
            type="button"
            aria-label={`Currency: ${nameOfCurrency(currency)}`}
            onClick={() => setChoosing(true)}
            className="flex h-9 items-center gap-1 rounded-full border px-3 text-[13px] font-medium"
          >
            {currency}
            <ChevronDownIcon className="size-4" />
          </button>
        )}
      </div>
      <Card className="flex flex-col gap-5 p-[18px]">
        <div aria-live="polite">
          <p className="text-[13px] text-muted-foreground">
            {formatMonth(`${month}-01`)}
            {month === thisMonth && " so far"}
          </p>
          <p className="text-[32px] leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:anywhere]">
            {formatMoney(total, currency)}
          </p>
          <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
            {compare(total, sumOf(rowsIn(before)), {
              currency,
              before: formatMonthName(`${before}-01`),
              unfinished: month === thisMonth,
            })}
          </p>
        </div>

        <MonthChart
          months={shown.map((one) => ({ month: one, amount: sumOf(rowsIn(one)) }))}
          currency={currency}
          selected={month}
          onSelect={(next) => onChange({ ...view, month: next === thisMonth ? undefined : next })}
        />

        {rows.length > 0 && (
          <>
            <Segments
              label="Show"
              value={view.by ?? "category"}
              options={[
                { value: "category", label: "Categories" },
                { value: "place", label: "Groups" },
              ]}
              onChange={(by) => onChange({ ...view, by: by === "place" ? by : undefined })}
            />
            {view.by === "place" ? (
              <PartList
                parts={byPlace(rows)}
                currency={currency}
                iconOf={(place) => <PlaceIcon place={place} />}
                searchOf={(place) => ({ month, currency, place })}
              />
            ) : (
              <PartList
                parts={byCategory(rows, (category) => categories[category].label)}
                currency={currency}
                iconOf={(category) => <CategoryIcon category={category} />}
                searchOf={(category) => ({ month, currency, category })}
              />
            )}
            <Link
              to="/spending"
              search={{ month, currency }}
              className="-mx-[18px] -mb-[18px] flex min-h-13 items-center justify-between border-t px-[18px] text-sm font-medium"
            >
              {count === 1 ? "See the expense" : `See all ${count} expenses`}
              <ChevronRightIcon className="size-[18px] text-subtle-foreground" />
            </Link>
          </>
        )}
      </Card>
      <PickerSheet
        open={choosing}
        onOpenChange={setChoosing}
        title="Currency"
        sections={[
          {
            options: currencies.map((code) => ({
              key: code,
              label: code,
              detail: nameOfCurrency(code),
              selected: code === currency,
              onSelect: () => onChange({ ...view, currency: code }),
            })),
          },
        ]}
      />
    </section>
  )
}

/** An unfinished month is not compared as if it were a whole one. */
const compare = (
  total: number,
  previous: number,
  options: { readonly currency: Currency; readonly before: string; readonly unfinished: boolean },
): string => {
  const { currency, before, unfinished } = options
  if (previous === 0) return `Nothing in ${before}`
  if (unfinished) return `${formatMoney(previous, currency)} in all of ${before}`
  if (total === previous) return `The same as ${before}`
  const difference = formatMoney(total - previous, currency)
  return `${difference} ${total > previous ? "more" : "less"} than ${before}`
}

function MonthChart({
  months,
  currency,
  selected,
  onSelect,
}: {
  months: ReadonlyArray<{ readonly month: string; readonly amount: number }>
  currency: Currency
  selected: string
  onSelect: (month: string) => void
}) {
  const most = Math.max(...months.map(({ amount }) => amount), 1)
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for forms
    <div role="group" aria-label="Months" className="flex">
      {months.map(({ month, amount }, index) => {
        const isSelected = month === selected
        return (
          <button
            key={month}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${formatMonth(`${month}-01`)}: ${formatMoney(amount, currency)}`}
            onClick={() => onSelect(month)}
            className="group relative flex flex-1 flex-col rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="flex h-28 w-full items-end justify-center border-b">
              <span
                className={cn(
                  "w-6 rounded-t-[4px] transition-colors",
                  isSelected
                    ? "bg-foreground"
                    : "bg-subtle-foreground/45 group-hover:bg-subtle-foreground/70",
                )}
                style={{ height: amount === 0 ? 0 : `max(3px, ${(amount / most) * 100}%)` }}
              />
            </span>
            <span
              className={cn(
                "w-full pt-2 text-center text-xs",
                isSelected ? "font-semibold" : "text-muted-foreground",
              )}
            >
              {formatShortMonth(`${month}-01`)}
            </span>
            {/* On a phone, tapping shows the amount above instead. */}
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute -top-2 z-10 hidden rounded-lg bg-foreground px-2 py-1 text-xs font-medium whitespace-nowrap text-background tabular-nums group-focus-visible:block [@media(hover:hover)]:group-hover:block",
                index === 0
                  ? "left-0"
                  : index === months.length - 1
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2",
              )}
            >
              {formatMoney(amount, currency)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function PlaceIcon({ place }: { place: PlaceFilter }) {
  const Icon = place === "oneToOne" ? UserIcon : UsersIcon
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
      <Icon aria-hidden className="size-[18px]" />
    </span>
  )
}

/** Each part with a bar, compared with the largest one. */
function PartList<K extends string>({
  parts,
  currency,
  iconOf,
  searchOf,
}: {
  parts: ReadonlyArray<Part<K>>
  currency: Currency
  iconOf: (key: K) => React.ReactNode
  searchOf: (key: K) => {
    month: string
    currency: Currency
    category?: Category
    place?: PlaceFilter
  }
}) {
  const most = Math.max(...parts.map(({ amount }) => amount))
  return (
    <ul className="-my-2 flex flex-col">
      {parts.map(({ key, name, amount }) => (
        <li key={key}>
          <Link
            to="/spending"
            search={searchOf(key)}
            className="-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 hover:bg-muted"
          >
            {iconOf(key)}
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="truncate font-medium">{name}</span>
                <span className="shrink-0 tabular-nums">{formatMoney(amount, currency)}</span>
              </span>
              <span
                aria-hidden
                className="h-1.5 rounded-r-[4px] bg-foreground/75"
                style={{ width: `max(3px, ${(amount / most) * 100}%)` }}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
