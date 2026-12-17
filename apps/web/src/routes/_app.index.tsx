import {
  Currency,
  type Dashboard,
  type FriendRequest,
  Month,
  type OpenBalance,
} from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { useState } from "react"
import { Awards } from "@/components/Awards"
import { ListSection, SectionTitle } from "@/components/Card"
import { IncomingRequest } from "@/components/IncomingRequest"
import { NewUser } from "@/components/NewUser"
import { RecapCard } from "@/components/RecapCard"
import { RecentActivity } from "@/components/RecentActivity"
import { SpendingCard, type SpendingView } from "@/components/SpendingCard"
import { TabPage } from "@/components/TabPage"
import { Totals } from "@/components/Totals"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { dashboardQuery, friendsQuery, useMe } from "@/lib/api"
import { formatDate, today } from "@/lib/dates"
import { byCurrency, isOld, type Mood, moodOf } from "@/lib/home"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/")({
  validateSearch: (search: Record<string, unknown>): SpendingView => ({
    month: Option.getOrUndefined(Schema.decodeUnknownOption(Month)(search.month)),
    currency: Option.getOrUndefined(Schema.decodeUnknownOption(Currency)(search.currency)),
    by: search.by === "place" ? "place" : undefined,
  }),
  loader: async ({ context: { queryClient } }) => {
    const date = today()
    await Promise.all([
      queryClient.ensureQueryData(dashboardQuery(date)),
      queryClient.ensureQueryData(friendsQuery),
    ])
    return { date }
  },
  component: HomePage,
})

const moodText: Record<Mood, string> = {
  happy: "Nothing to worry about",
  worried: "You owe more than you are owed",
  asleep: "Nothing to settle",
}

function HomePage() {
  const me = useMe()
  const { date } = Route.useLoaderData()
  const { data } = useSuspenseQuery(dashboardQuery(date))
  const { data: overview } = useSuspenseQuery(friendsQuery)
  const mood = moodOf(data.balances)
  const isNew = overview.friends.length === 0 && overview.incoming.length === 0 && !data.hasExpenses

  return (
    <TabPage
      title={`Hi ${firstName(me.name)}`}
      mood={mood}
      detail={data.hasExpenses ? moodText[mood] : undefined}
    >
      {isNew ? <NewUser /> : <Home data={data} date={date} requests={overview.incoming} />}
    </TabPage>
  )
}

const MAX_BALANCES = 3

function Home({
  data,
  date,
  requests,
}: {
  data: Dashboard
  date: string
  requests: ReadonlyArray<FriendRequest>
}) {
  const navigate = Route.useNavigate()
  const { hasExpenses, recent, spending, recap, awards } = data
  const balances = byCurrency(data.balances)
  const old = balances.filter((balance) => isOld(balance, date))
  const others = balances.filter((balance) => !isOld(balance, date))

  return (
    <div className="flex flex-col gap-6">
      <Totals balances={balances} hasExpenses={hasExpenses} />

      {requests.length + old.length > 0 && (
        <ListSection title="To do">
          {requests.map((request) => (
            <IncomingRequest key={request.id} request={request} explain />
          ))}
          {old.map((balance) => (
            <BalanceRow key={keyOf(balance)} balance={balance} showSince />
          ))}
        </ListSection>
      )}

      {others.length > 0 && <OpenBalances balances={others} />}

      <SpendingCard
        spending={spending}
        today={date}
        view={Route.useSearch()}
        onChange={(view) => navigate({ search: view, replace: true, resetScroll: false })}
      />

      {recent.length > 0 && <RecentActivity entries={recent} />}

      {recap !== null && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Group recap</SectionTitle>
          <RecapCard
            recap={recap}
            title={
              <h3 className="text-[17px] font-semibold [overflow-wrap:anywhere]">
                <Link
                  to="/groups/$groupId/recap"
                  params={{ groupId: recap.group.id }}
                  className="hover:underline"
                >
                  {recap.group.name}
                </Link>
              </h3>
            }
          />
        </section>
      )}

      {awards !== null && <Awards awards={awards} today={date} />}
    </div>
  )
}

const keyOf = ({ person, currency }: OpenBalance) => `${person.id}${currency}`

function OpenBalances({ balances }: { balances: ReadonlyArray<OpenBalance> }) {
  const [showAll, setShowAll] = useState(false)
  const hidden = showAll ? 0 : balances.length - MAX_BALANCES
  return (
    <ListSection title="Settle up with">
      {(hidden > 0 ? balances.slice(0, MAX_BALANCES) : balances).map((balance) => (
        <BalanceRow key={keyOf(balance)} balance={balance} />
      ))}
      {hidden > 0 && (
        <li>
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="min-h-12 w-full text-sm font-medium"
          >
            Show {hidden} more
          </button>
        </li>
      )}
    </ListSection>
  )
}

function BalanceRow({
  balance: { person, currency, amount, since },
  showSince = false,
}: {
  balance: OpenBalance
  showSince?: boolean
}) {
  const iOwe = amount < 0
  const name = firstName(person.name)
  return (
    <li className="flex min-h-17 items-center gap-3 py-2.5">
      <Link
        to="/people/$userId"
        params={{ userId: person.id }}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <UserAvatar person={person} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm leading-snug">
            {iOwe ? `You owe ${name}` : `${name} owes you`}
          </span>
          <span
            className={`block text-[15px] font-semibold tabular-nums [overflow-wrap:anywhere] ${iOwe ? "text-owe" : "text-owed"}`}
          >
            {formatMoney(amount, currency)}
          </span>
          {showSince && (
            <span className="block text-[13px] text-muted-foreground">
              Since {formatDate(since)}
            </span>
          )}
        </span>
      </Link>
      <Button asChild variant="outline" size="sm">
        <Link to="/settle/$userId" params={{ userId: person.id }} search={{ currency }}>
          Settle up
        </Link>
      </Button>
    </li>
  )
}
