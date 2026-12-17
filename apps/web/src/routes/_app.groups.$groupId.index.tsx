import { type Debt, type GroupDetail, GroupId, type Person } from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  ArrowRightIcon,
  CheckIcon,
  PlusIcon,
  ReceiptIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react"
import { useState } from "react"
import { BalanceLines, SettledUp } from "@/components/Balance"
import { Card, ListSection } from "@/components/Card"
import { HistoryList } from "@/components/HistoryList"
import { EmptyState, Page } from "@/components/Page"
import { Segments } from "@/components/Segments"
import { NotFound } from "@/components/StatusPages"
import { AvatarStack, UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { groupHistoryQuery, groupQuery, idFrom, useMe } from "@/lib/api"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

type Tab = "expenses" | "balances"

export const Route = createFileRoute("/_app/groups/$groupId/")({
  validateSearch: (search: Record<string, unknown>): { tab?: "balances" } =>
    search.tab === "balances" ? { tab: "balances" } : {},
  loader: async ({ context, params }) => {
    const groupId = idFrom(GroupId, params.groupId)
    const group = await context.queryClient.ensureQueryData(groupQuery(groupId))
    if (group !== null) {
      await context.queryClient.ensureInfiniteQueryData(groupHistoryQuery(groupId))
    }
    return { groupId }
  },
  component: GroupPage,
})

function GroupPage() {
  const { groupId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(groupQuery(groupId))
  return data === null ? <NotFound /> : <Group group={data} />
}

function Group({ group }: { group: GroupDetail }) {
  const me = useMe()
  const navigate = Route.useNavigate()
  const { tab = "expenses" } = Route.useSearch()
  const people = group.members.map((member) => member.person)
  const myDebts = group.debts.filter((debt) => debt.debtor === me.id || debt.creditor === me.id)
  const alone = people.length === 1

  return (
    <Page title={group.name} back={{ label: "Groups", link: { to: "/groups" } }}>
      <div className="flex flex-col gap-5 pb-9">
        <Card className="flex flex-col gap-4 p-[18px]">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[15px] leading-normal">
              {group.balances.length > 0 ? (
                <BalanceLines balances={group.balances} owed="You are owed" />
              ) : // Being owed by one person and owing another can add up to zero.
              myDebts.length > 0 ? (
                <span>You are even overall</span>
              ) : group.hasExpenses ? (
                <SettledUp />
              ) : (
                <span className="text-muted-foreground">No expenses yet</span>
              )}
            </div>
            <Link
              to="/groups/$groupId/members"
              params={{ groupId: group.id }}
              aria-label={`Members (${people.length})`}
              className="-m-2 flex min-h-11 shrink-0 items-center rounded-full p-2 hover:bg-muted"
            >
              <AvatarStack people={people} on="card" />
            </Link>
          </div>
          <div className="grid auto-cols-fr grid-flow-col gap-2.5">
            <Button asChild className="px-3">
              <Link to="/expenses/new" search={{ group: group.id }}>
                <PlusIcon />
                Add expense
              </Link>
            </Button>
            {myDebts.length > 0 && <SettleUp group={group} debts={myDebts} />}
          </div>
        </Card>

        {alone && !group.hasExpenses ? (
          <EmptyState
            icon={<UsersIcon />}
            title="Only you are here"
            actions={
              <Button asChild>
                <Link to="/groups/$groupId/members" params={{ groupId: group.id }}>
                  Add people
                </Link>
              </Button>
            }
          >
            Add the people you want to share expenses with.
          </EmptyState>
        ) : (
          <>
            <Segments<Tab>
              label="Show"
              value={tab}
              options={[
                { value: "expenses", label: "Expenses" },
                { value: "balances", label: "Balances" },
              ]}
              onChange={(next) =>
                navigate({
                  search: next === "balances" ? { tab: next } : {},
                  replace: true,
                  resetScroll: false,
                })
              }
            />
            {tab === "balances" ? (
              <Balances group={group} />
            ) : (
              <HistoryList
                query={groupHistoryQuery(group.id)}
                empty={
                  <EmptyState icon={<ReceiptIcon />} title="No expenses yet">
                    Add the first one and Settle works out who owes whom.
                  </EmptyState>
                }
              />
            )}
          </>
        )}
      </div>
    </Page>
  )
}

/** Goes straight to the payment, or asks who it is with first. */
function SettleUp({ group, debts }: { group: GroupDetail; debts: ReadonlyArray<Debt> }) {
  const me = useMe()
  const [choosing, setChoosing] = useState(false)
  const [first, ...others] = debts
  if (first === undefined) return null

  const otherIn = (debt: Debt) => (debt.debtor === me.id ? debt.creditor : debt.debtor)
  const linkFor = (debt: Debt) =>
    ({
      to: "/settle/$userId",
      params: { userId: otherIn(debt) },
      search: { place: group.id, currency: debt.currency },
    }) as const

  if (others.length === 0) {
    return (
      <Button asChild variant="outline" className="px-3">
        <Link {...linkFor(first)}>Settle up</Link>
      </Button>
    )
  }
  return (
    <>
      <Button variant="outline" className="px-3" onClick={() => setChoosing(true)}>
        Settle up
      </Button>
      <Sheet open={choosing} onOpenChange={setChoosing} title="Settle up with">
        <ul className="divide-y">
          {debts.map((debt) => {
            const other = group.members.find((member) => member.person.id === otherIn(debt))?.person
            return (
              other && (
                <li key={`${other.id}${debt.currency}`}>
                  <Link {...linkFor(debt)} className="flex min-h-16 items-center gap-3 py-2.5">
                    <UserAvatar person={other} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                      {other.name}
                    </span>
                    <span className="text-right text-[13px] tabular-nums">
                      <DebtText debt={debt} />
                    </span>
                  </Link>
                </li>
              )
            )
          })}
        </ul>
      </Sheet>
    </>
  )
}

function DebtText({ debt }: { debt: Debt }) {
  const me = useMe()
  const iOwe = debt.debtor === me.id
  return (
    <span className={iOwe ? "text-owe" : "text-owed"}>
      <span className="block text-xs">{iOwe ? "You owe" : "Owes you"}</span>
      <b className="text-[15px] font-semibold">{formatMoney(debt.amount, debt.currency)}</b>
    </span>
  )
}

function Balances({ group }: { group: GroupDetail }) {
  const me = useMe()
  const isMine = (debt: Debt) => debt.debtor === me.id || debt.creditor === me.id
  const mine = group.debts.filter(isMine)
  const others = group.debts.filter((debt) => !isMine(debt))
  const people = new Map(group.members.map(({ person }) => [person.id, person]))

  return (
    <div className="flex flex-col gap-5">
      {group.debts.length === 0 && (
        <EmptyState
          icon={<CheckIcon className="text-owed" />}
          title={group.hasExpenses ? "Everyone is settled up" : "Nothing to settle"}
        >
          {group.hasExpenses
            ? "Nobody in this group owes anything."
            : "Balances show up here after the first expense."}
        </EmptyState>
      )}
      {mine.length > 0 && (
        <ListSection title="You">
          {mine.map((debt) => (
            <DebtRow key={keyOf(debt)} debt={debt} people={people} groupId={group.id} />
          ))}
        </ListSection>
      )}
      {others.length > 0 && (
        <ListSection title={mine.length > 0 ? "Others" : "You are settled up. Others are not."}>
          {others.map((debt) => (
            <DebtRow key={keyOf(debt)} debt={debt} people={people} groupId={group.id} />
          ))}
        </ListSection>
      )}
      {group.totals.length > 0 && (
        <Card className="flex flex-col gap-4 p-[18px]">
          <div className="flex items-start justify-between gap-4">
            <span className="text-sm text-muted-foreground">Total spent</span>
            <span className="flex flex-col text-right text-[15px] font-semibold tabular-nums">
              {group.totals.map(({ currency, amount }) => (
                <span key={currency}>{formatMoney(amount, currency)}</span>
              ))}
            </span>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/groups/$groupId/recap" params={{ groupId: group.id }}>
              <SparklesIcon />
              See the recap
            </Link>
          </Button>
        </Card>
      )}
    </div>
  )
}

const keyOf = (debt: Debt) => `${debt.debtor}${debt.creditor}${debt.currency}`

function DebtRow({
  debt,
  people,
  groupId,
}: {
  debt: Debt
  people: ReadonlyMap<string, Person>
  groupId: GroupId
}) {
  const me = useMe()
  const debtor = people.get(debt.debtor)
  const creditor = people.get(debt.creditor)
  if (debtor === undefined || creditor === undefined) return null
  const iOwe = debtor.id === me.id
  const isMine = iOwe || creditor.id === me.id
  const amount = formatMoney(debt.amount, debt.currency)
  const sentence = iOwe
    ? `You owe ${firstName(creditor.name)}`
    : `${firstName(debtor.name)} owes ${creditor.id === me.id ? "you" : firstName(creditor.name)}`

  return (
    <li className="flex min-h-18 items-center gap-3 py-2.5">
      <span className="flex shrink-0 items-center gap-1">
        <UserAvatar person={debtor} size={32} />
        <ArrowRightIcon className="size-3.5 text-subtle-foreground" />
        <UserAvatar person={creditor} size={32} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-snug">{sentence}</span>
        <span
          className={`block text-[15px] font-semibold tabular-nums ${isMine ? (iOwe ? "text-owe" : "text-owed") : ""}`}
        >
          {amount}
        </span>
      </span>
      {isMine && (
        <Button asChild variant="outline" size="sm">
          <Link
            to="/settle/$userId"
            params={{ userId: iOwe ? creditor.id : debtor.id }}
            search={{ place: groupId, currency: debt.currency }}
          >
            Settle up
          </Link>
        </Button>
      )}
    </li>
  )
}
