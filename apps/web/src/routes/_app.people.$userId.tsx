import { type Balance, type Currency, type PersonDetail, UserId } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import { ChevronRightIcon, EllipsisIcon, InfoIcon, PlusIcon, UserMinusIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { AddFriendButton } from "@/components/AddFriendButton"
import { BalanceHero, BalanceSummary, SettledUp } from "@/components/Balance"
import { Card, ListSection, SectionTitle } from "@/components/Card"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { HistoryList } from "@/components/HistoryList"
import { Page } from "@/components/Page"
import { NotFound } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { api, idFrom, personHistoryQuery, personQuery } from "@/lib/api"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"
import { ONE_TO_ONE } from "@/lib/settling"

export const Route = createFileRoute("/_app/people/$userId")({
  loader: async ({ context, params }) => {
    const userId = idFrom(UserId, params.userId)
    const person = await context.queryClient.ensureQueryData(personQuery(userId))
    if (person !== null) {
      await context.queryClient.ensureInfiniteQueryData(personHistoryQuery(userId))
    }
    return { userId }
  },
  component: FriendPage,
})

function FriendPage() {
  const { userId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(personQuery(userId))
  return data === null ? <NotFound /> : <Friend detail={data} />
}

/** Currencies that are even overall, while single places are still open. */
const hiddenDebts = (detail: PersonDetail) => {
  const visible = new Set(detail.balances.map((balance) => balance.currency))
  const hidden = new Map<
    Currency,
    Array<{ place: PersonDetail["places"][number]; amount: number }>
  >()
  for (const place of detail.places) {
    for (const { currency, amount } of place.balances) {
      if (visible.has(currency)) continue
      hidden.set(currency, [...(hidden.get(currency) ?? []), { place, amount }])
    }
  }
  return [...hidden]
}

function Friend({ detail }: { detail: PersonDetail }) {
  const { person, balances, hasExpenses, relationship, places } = detail
  const isFriend = relationship === "friends"
  const hidden = hiddenDebts(detail)

  return (
    <Page
      title={person.name}
      hideTitle
      back={{ label: "Friends", link: { to: "/friends" } }}
      action={isFriend && <FriendMenu detail={detail} />}
    >
      <div className="flex flex-col gap-6 pb-9">
        <div className="flex flex-col items-center gap-3">
          <UserAvatar person={person} size={72} />
          <h1 className="text-center text-[22px] leading-tight font-semibold text-balance [overflow-wrap:anywhere]">
            {person.name}
          </h1>
          {balances.length > 0 && <BalanceHero balances={balances} />}
          {balances.length === 0 &&
            hidden.length === 0 &&
            (hasExpenses ? (
              <SettledUp />
            ) : (
              <p className="text-sm text-muted-foreground">No expenses yet</p>
            ))}
          {!isFriend && <AddFriendButton person={person} relationship={relationship} />}
        </div>

        {(balances.length > 0 || isFriend) && (
          <div className="mx-auto grid w-full max-w-md auto-cols-fr grid-flow-col gap-2.5">
            {balances.length > 0 && (
              <Button asChild>
                <Link to="/settle/$userId" params={{ userId: person.id }}>
                  Settle up
                </Link>
              </Button>
            )}
            {isFriend && (
              <Button asChild variant={balances.length > 0 ? "outline" : "default"}>
                <Link to="/expenses/new" search={{ friend: person.id }}>
                  <PlusIcon />
                  Add expense
                </Link>
              </Button>
            )}
          </div>
        )}

        {hidden.map(([currency, open]) => (
          <EvenOverall key={currency} detail={detail} currency={currency} open={open} />
        ))}

        {places.length > 0 && hasExpenses && (
          <ListSection title="Balance by place">
            {places.map((place) => (
              <li key={place.group?.id ?? ONE_TO_ONE}>
                <PlaceRow place={place} />
              </li>
            ))}
          </ListSection>
        )}

        {(isFriend || hasExpenses) && (
          <section className="flex flex-col gap-3">
            <SectionTitle>{isFriend ? "One-to-one history" : "History between you"}</SectionTitle>
            <HistoryList
              query={personHistoryQuery(person.id)}
              empty={
                <p className="rounded-card border border-dashed px-5 py-6 text-center text-sm leading-normal text-muted-foreground">
                  {isFriend
                    ? `Expenses between you and ${firstName(person.name)} will show up here.`
                    : "Nothing between you yet."}
                </p>
              }
            />
          </section>
        )}
      </div>
    </Page>
  )
}

function PlaceRow({ place }: { place: PersonDetail["places"][number] }) {
  const balance = (balances: ReadonlyArray<Balance>) => (
    // Only places with a balance matter here, so a zero is simply settled.
    <BalanceSummary balances={balances} hasExpenses />
  )
  const classes = "flex min-h-16 items-center gap-3 py-2.5"
  if (place.group === null) {
    return (
      <div className={classes}>
        <span className="min-w-0 flex-1 text-[15px] font-medium">One-to-one</span>
        {balance(place.balances)}
        <span className="w-[18px]" />
      </div>
    )
  }
  return (
    <Link to="/groups/$groupId" params={{ groupId: place.group.id }} className={classes}>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{place.group.name}</span>
      {balance(place.balances)}
      <ChevronRightIcon className="size-[18px] shrink-0 text-subtle-foreground" />
    </Link>
  )
}

/** Debts that cancel out overall still keep both people from leaving a group. */
function EvenOverall({
  detail: { person },
  currency,
  open,
}: {
  detail: PersonDetail
  currency: Currency
  open: ReadonlyArray<{ place: PersonDetail["places"][number]; amount: number }>
}) {
  const name = firstName(person.name)
  const nameOf = (place: PersonDetail["places"][number]) => place.group?.name ?? "One-to-one"
  return (
    <Card className="flex flex-col gap-3 p-[18px]">
      <div className="flex gap-2.5">
        <InfoIcon className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" />
        <div>
          <h2 className="text-[15px] font-semibold">You are even overall</h2>
          <p className="mt-1 text-sm leading-normal text-muted-foreground">
            What you owe {name} in one place is what {name} owes you in another. If you want to
            clear a place, record a payment for it.
          </p>
        </div>
      </div>
      <ul className="divide-y border-t">
        {open.map(({ place, amount }) => (
          <li key={place.group?.id ?? ONE_TO_ONE} className="flex min-h-16 items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium">{nameOf(place)}</span>
              <span className={`text-[13px] tabular-nums ${amount < 0 ? "text-owe" : "text-owed"}`}>
                {amount < 0 ? "You owe" : "Owes you"} {formatMoney(amount, currency)}
              </span>
            </span>
            <Button asChild variant="outline" size="sm">
              <Link
                to="/settle/$userId"
                params={{ userId: person.id }}
                search={{ place: place.group?.id ?? ONE_TO_ONE, currency }}
                aria-label={`Settle up in ${nameOf(place)}`}
              >
                Settle up
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function FriendMenu({ detail: { person, places } }: { detail: PersonDetail }) {
  const navigate = Route.useNavigate()
  const [confirming, setConfirming] = useState(false)
  const canRemove = places.every((place) => place.balances.length === 0)
  const remove = useMutation({
    mutationFn: () => Effect.runPromise(api.friends.remove({ params: { userId: person.id } })),
    onSuccess: async () => {
      await navigate({ to: "/friends" })
      toast.success(`${firstName(person.name)} was removed`)
    },
  })

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More">
            <EllipsisIcon className="size-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            <UserMinusIcon />
            Remove friend
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {canRemove ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Remove ${person.name}?`}
          action={{ label: "Remove friend", onSelect: () => remove.mutate() }}
        >
          You can add them again later.
        </ConfirmDialog>
      ) : (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`You cannot remove ${firstName(person.name)} yet`}
        >
          Settle up first.
        </ConfirmDialog>
      )}
    </>
  )
}
