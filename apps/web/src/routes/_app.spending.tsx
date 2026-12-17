import { Category, Currency, GroupId, Month, type SpendingItem } from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { ReceiptIcon, XIcon } from "lucide-react"
import { Card } from "@/components/Card"
import { DateTile } from "@/components/HistoryList"
import { EmptyState, Page } from "@/components/Page"
import { Button } from "@/components/ui/button"
import { spendingQuery } from "@/lib/api"
import { categories } from "@/lib/categories"
import { formatMonth, today } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { currenciesOf, type PlaceFilter, placeName, placeOf, sumOf } from "@/lib/spending"

interface Search {
  readonly month?: string
  readonly currency?: Currency
  readonly category?: Category
  readonly place?: PlaceFilter
}

const PlaceFilterSchema = Schema.Union([Schema.Literal("oneToOne"), GroupId])
const read = <S extends Schema.ConstraintDecoder<unknown>>(schema: S, value: unknown) =>
  Option.getOrUndefined(Schema.decodeUnknownOption(schema)(value)) as S["Type"] | undefined

/** Your share of every expense in one month, for one category or group if asked. */
export const Route = createFileRoute("/_app/spending")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    month: read(Month, search.month),
    currency: read(Currency, search.currency),
    category: read(Category, search.category),
    place: read(PlaceFilterSchema, search.place),
  }),
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: async ({ context, deps }) => {
    const month = deps.month ?? today().slice(0, 7)
    await context.queryClient.ensureQueryData(spendingQuery(month))
    return { month }
  },
  component: SpendingPage,
})

function SpendingPage() {
  const { month } = Route.useLoaderData()
  const { category, place, ...search } = Route.useSearch()
  const { data } = useSuspenseQuery(spendingQuery(month))
  const currency = search.currency ?? currenciesOf(data)[0]
  const items = data.filter(
    (item) =>
      item.currency === currency &&
      (category === undefined || item.category === category) &&
      (place === undefined || placeOf(item) === place),
  )
  const filter =
    category !== undefined
      ? categories[category].label
      : place !== undefined
        ? placeName(data.find((item) => placeOf(item) === place) ?? { group: null })
        : null

  return (
    <Page
      title={formatMonth(`${month}-01`)}
      back={{ label: "Home", link: { to: "/", search: { month, currency } } }}
    >
      <div className="flex flex-col gap-5 pb-9">
        {currency !== undefined && (
          <Card className="flex flex-col items-center gap-1.5 px-5 py-6 text-center">
            <p className="text-sm text-muted-foreground">
              Your share of {items.length} {items.length === 1 ? "expense" : "expenses"}
            </p>
            <p className="text-[40px] leading-tight font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]">
              {formatMoney(sumOf(items), currency)}
            </p>
            {filter !== null && (
              <Button asChild variant="outline" size="sm" className="mt-1.5 max-w-full">
                <Link
                  to="/spending"
                  search={{ month, currency }}
                  replace
                  aria-label={`${filter}. Show everything instead`}
                >
                  <span className="truncate">{filter}</span>
                  <XIcon />
                </Link>
              </Button>
            )}
          </Card>
        )}
        {items.length === 0 ? (
          <EmptyState icon={<ReceiptIcon />} title="No expenses">
            You had no share in any expense here.
          </EmptyState>
        ) : (
          <ul className="flex flex-col">
            {items.map((item) => (
              <ItemRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </div>
    </Page>
  )
}

function ItemRow({ item }: { item: SpendingItem }) {
  const classes = "-mx-2 flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2"
  const content = (
    <>
      <DateTile date={item.spentOn} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{item.description}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {categories[item.category].label} · {placeName(item)}
        </span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums">
        {formatMoney(item.amount, item.currency)}
      </span>
    </>
  )
  return (
    <li>
      {item.canOpen ? (
        <Link
          to="/expenses/$expenseId"
          params={{ expenseId: item.id }}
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
