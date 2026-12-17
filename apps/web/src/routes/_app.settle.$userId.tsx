import {
  Currency,
  GroupId,
  type PersonDetail,
  type Settlement,
  SettlementId,
  UserId,
} from "@settle/domain"
import { useIsFetching, useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option, Schema } from "effect"
import { CheckIcon, ChevronDownIcon, CircleCheckIcon, InfoIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { BalanceSummary } from "@/components/Balance"
import { Card, SectionTitle } from "@/components/Card"
import { DateRow, Problem } from "@/components/Field"
import { EmptyState, Page, PageFooter } from "@/components/Page"
import { FromTo, PaymentParts } from "@/components/PaymentParts"
import { Segments } from "@/components/Segments"
import { NotFound } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api, idFrom, personQuery, useMe } from "@/lib/api"
import { formatDate, today } from "@/lib/dates"
import { formatAmountText, formatMoney, nameOfCurrency, parseAmount, symbolOf } from "@/lib/money"
import { firstName } from "@/lib/people"
import {
  ONE_TO_ONE,
  type OpenPlace,
  openCurrencies,
  openPlaces,
  previewPayment,
  scopeOf,
  sumOf,
} from "@/lib/settling"

type PlaceKey = OpenPlace["key"]

const isPlaceKey = (value: unknown): value is PlaceKey =>
  value === ONE_TO_ONE || Schema.is(GroupId)(value)

export const Route = createFileRoute("/_app/settle/$userId")({
  validateSearch: (search: Record<string, unknown>): { place?: PlaceKey; currency?: Currency } => ({
    place: isPlaceKey(search.place) ? search.place : undefined,
    currency: Option.getOrUndefined(Schema.decodeUnknownOption(Currency)(search.currency)),
  }),
  loader: async ({ context, params }) => {
    const userId = idFrom(UserId, params.userId)
    await context.queryClient.ensureQueryData(personQuery(userId))
    return { userId }
  },
  component: SettlePage,
})

function SettlePage() {
  const { userId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(personQuery(userId))
  const [recorded, setRecorded] = useState<Settlement | null>(null)
  if (data === null) return <NotFound />
  if (recorded !== null) return <Recorded detail={data} payment={recorded} />
  return <SettleUp detail={data} onRecorded={setRecorded} />
}

function SettleUp({
  detail,
  onRecorded,
}: {
  detail: PersonDetail
  onRecorded: (payment: Settlement) => void
}) {
  const search = Route.useSearch()
  const currencies = openCurrencies(detail)
  const [chosen, setChosen] = useState(search.currency)
  const currency = currencies.find((open) => open === chosen) ?? currencies[0]
  const name = firstName(detail.person.name)

  return (
    <Page
      title="Settle up"
      back={{
        label: detail.person.name,
        link: { to: "/people/$userId", params: { userId: detail.person.id } },
      }}
    >
      {currency === undefined ? (
        <EmptyState
          icon={<CheckIcon className="text-owed" />}
          title={`You are settled up with ${name}`}
        >
          There is nothing to record.
        </EmptyState>
      ) : (
        <>
          {currencies.length > 1 && (
            <div className="mb-5 flex flex-col gap-2.5">
              <SectionTitle>Currency of this payment</SectionTitle>
              <Segments
                label="Currency of this payment"
                value={currency}
                options={currencies.map((open) => ({
                  value: open,
                  label: symbolOf(open) === open ? open : `${symbolOf(open)} ${open}`,
                }))}
                onChange={setChosen}
              />
            </div>
          )}
          <PaymentForm
            key={currency}
            detail={detail}
            currency={currency}
            startPlace={search.place}
            otherCurrencies={currencies.length > 1}
            onRecorded={onRecorded}
          />
        </>
      )}
    </Page>
  )
}

const whereIs = (place: OpenPlace | undefined) =>
  place === undefined || place.key === ONE_TO_ONE ? "One-to-one" : `In ${place.name}`

function PaymentForm({
  detail: { person, ...detail },
  currency,
  startPlace,
  otherCurrencies,
  onRecorded,
}: {
  detail: PersonDetail
  currency: Currency
  startPlace: PlaceKey | undefined
  otherCurrencies: boolean
  onRecorded: (payment: Settlement) => void
}) {
  const me = useMe()
  const name = firstName(person.name)
  const open = openPlaces({ person, ...detail }, currency)
  const evenOverall = sumOf(open) === 0

  // Created once, so recording again after a lost connection adds nothing twice.
  const [id] = useState(() => SettlementId.make(crypto.randomUUID()))
  const [chosenPlace, setChosenPlace] = useState<PlaceKey | null>(startPlace ?? null)
  const [typed, setTyped] = useState<string | null>(null)
  const [paidOn, setPaidOn] = useState(() => today())

  // What was chosen may be settled by now. And there is no single payment for
  // everything when it adds up to zero.
  const single =
    open.find((place) => place.key === chosenPlace) ?? (evenOverall ? open[0] : undefined)
  const covered = single === undefined ? open : [single]
  const balance = sumOf(covered)
  const owed = Math.abs(balance)
  const iPay = balance < 0
  const payer = iPay ? me : person
  const receiver = iPay ? person : me

  // Follows the balance until someone types something else.
  const text = typed ?? formatAmountText(owed, currency)
  const amount = parseAmount(text, currency) ?? 0
  const parts = previewPayment(covered, amount)
  const problem =
    amount <= 0
      ? "Enter an amount."
      : parts === null
        ? `${iPay ? `You owe ${name}` : `${name} owes you`} ${formatMoney(owed, currency)}. Enter that amount or less.`
        : null
  const left = owed - amount

  const record = useMutation({
    mutationFn: () =>
      Effect.runPromise(
        api.settlements.create({
          payload: {
            id,
            personId: person.id,
            paidBy: payer.id,
            currency,
            amount,
            scope: scopeOf(single?.key ?? null),
            paidOn,
          },
        }),
      ),
    onSuccess: onRecorded,
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem === null) record.mutate()
  }

  const choose = (place: PlaceKey | null) => {
    setChosenPlace(place)
    setTyped(null)
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col md:flex-none">
      <div className="flex flex-col gap-5 pb-4">
        <div className="flex flex-col items-center gap-3">
          <FromTo from={payer} to={receiver} />
          <p className="text-[17px] font-semibold">
            {iPay ? `You paid ${name}` : `${name} paid you`}
          </p>
        </div>

        <Card className="flex flex-col items-center gap-2 px-4 py-5">
          <label className="flex max-w-full items-baseline gap-1.5">
            <span className="text-2xl font-semibold text-muted-foreground">
              {symbolOf(currency)}
            </span>
            <span className="sr-only">Amount in {nameOfCurrency(currency)}</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              value={text}
              aria-invalid={problem !== null}
              aria-describedby="amount-help"
              onFocus={(event) => event.target.select()}
              onChange={(event) => setTyped(event.target.value)}
              className={`field-sizing-content max-w-full min-w-16 bg-transparent font-semibold tracking-[-0.03em] tabular-nums outline-none ${text.length > 12 ? "text-2xl" : "text-[40px] leading-tight"}`}
            />
          </label>
          <div id="amount-help" className="text-center">
            {problem !== null ? (
              <Problem>{problem}</Problem>
            ) : (
              <p className="text-[13px] text-muted-foreground tabular-nums">
                {left === 0
                  ? "Full balance · you can enter less"
                  : `Part of ${formatMoney(owed, currency)}`}
              </p>
            )}
          </div>
          {left !== 0 && typed !== null && (
            <Button variant="ghost" size="sm" onClick={() => setTyped(null)}>
              Use the full balance
            </Button>
          )}
        </Card>

        {open.length > 1 && (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Covers</SectionTitle>
            {evenOverall ? (
              <p className="text-sm leading-normal text-muted-foreground">
                You are even overall, so choose which place this payment is for.
              </p>
            ) : (
              <Segments
                label="Covers"
                value={single === undefined ? "everything" : "one"}
                options={[
                  { value: "everything", label: "Everything" },
                  { value: "one", label: "One place" },
                ]}
                onChange={(value) => choose(value === "one" ? (open[0]?.key ?? null) : null)}
              />
            )}
            {single !== undefined && (
              <Card>
                <ul className="divide-y px-4 py-1">
                  {open.map((place) => (
                    <li key={place.key}>
                      <label className="flex min-h-15 cursor-pointer items-center gap-3 py-2">
                        <input
                          type="radio"
                          name="place"
                          className="size-5 accent-primary"
                          checked={place.key === single.key}
                          onChange={() => choose(place.key)}
                        />
                        <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                          {place.name}
                        </span>
                        <BalanceSummary
                          balances={[{ currency, amount: place.balance }]}
                          hasExpenses
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        )}

        {problem === null && parts !== null && (
          <Card className="flex flex-col gap-1 bg-muted p-[18px] ring-0">
            <p className="text-[13px] text-muted-foreground">Afterwards</p>
            <p className="text-[17px] font-semibold tabular-nums">
              {left > 0
                ? `${iPay ? `You still owe ${name}` : `${name} still owes you`} ${formatMoney(left, currency)}`
                : single !== undefined && open.length > 1
                  ? `Settled up ${single.key === ONE_TO_ONE ? "one-to-one" : `in ${single.name}`}`
                  : `Settled up with ${name}${otherCurrencies ? ` in ${currency}` : ""}`}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {single === undefined
                ? open.length > 1
                  ? "Across all groups and one-to-one"
                  : whereIs(open[0])
                : open.length > 1
                  ? "Other places stay as they are"
                  : whereIs(single)}
            </p>
            {covered.length > 1 && (
              <details className="group mt-2 border-t pt-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
                  How this is worked out
                  <ChevronDownIcon className="size-[18px] transition-transform group-open:rotate-180" />
                </summary>
                <div className="pt-1 pb-1">
                  <PaymentParts
                    parts={parts}
                    currency={currency}
                    payer={iPay ? "You" : name}
                    receiver={iPay ? name : "You"}
                    total={amount}
                  />
                </div>
              </details>
            )}
          </Card>
        )}

        <Card>
          <ul className="px-4">
            <DateRow value={paidOn} onChange={setPaidOn} />
          </ul>
        </Card>

        <p className="flex gap-2 text-[13px] leading-normal text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" />
          Settle only records a payment {iPay ? "you" : name} already made in cash, by UPI or by
          bank transfer. No money moves.
        </p>
      </div>
      <PageFooter>
        <Button type="submit" size="lg" disabled={problem !== null} pending={record.isPending}>
          {record.isPending ? "Recording…" : "Record payment"}
        </Button>
      </PageFooter>
    </form>
  )
}

function Recorded({ detail, payment }: { detail: PersonDetail; payment: Settlement }) {
  const me = useMe()
  const { person } = detail
  const name = firstName(person.name)
  // The balance on screen is from before the payment until this is done.
  const updating = useIsFetching({ queryKey: personQuery(person.id).queryKey }) > 0
  const iPaid = payment.from.id === me.id

  return (
    <div className="flex flex-1 flex-col md:flex-none md:py-12">
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center md:flex-none">
        <CircleCheckIcon className="mb-2 size-18 stroke-[1.25] text-owed" />
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">
          Payment recorded
        </h1>
        <p className="max-w-80 text-base leading-normal text-balance text-muted-foreground tabular-nums">
          {iPaid ? `You paid ${name}` : `${name} paid you`}{" "}
          {formatMoney(payment.amount, payment.currency)} on {formatDate(payment.paidOn)}.
        </p>
        <Card className="mt-4 flex min-h-18 w-full max-w-md items-center gap-3 px-4 py-3 text-left">
          <UserAvatar person={person} />
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{person.name}</span>
          {updating ? (
            <span
              role="status"
              aria-label="Updating the balance"
              className="h-4 w-20 animate-pulse rounded-full bg-muted"
            />
          ) : (
            <BalanceSummary balances={detail.balances} hasExpenses />
          )}
        </Card>
      </div>
      <div className="flex flex-col gap-2 pb-7 md:mx-auto md:w-full md:max-w-md">
        <Button asChild size="lg">
          <Link to="/people/$userId" params={{ userId: person.id }} replace>
            Done
          </Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/payments/$paymentId" params={{ paymentId: payment.id }} replace>
            View payment
          </Link>
        </Button>
      </div>
    </div>
  )
}
