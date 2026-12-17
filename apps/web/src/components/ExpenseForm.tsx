import {
  Category,
  Currency,
  type Expense,
  ExpenseId,
  type ExpenseInput,
  type ExpensePlace,
  guessCategory,
  type Person,
  type UserId,
} from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { ChevronDownIcon, UsersIcon } from "lucide-react"
import { type FormEvent, type ReactNode, useRef, useState } from "react"
import { Card } from "@/components/Card"
import { CategoryIcon } from "@/components/CategoryIcon"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { ChoiceRow, DateRow, Problem } from "@/components/Field"
import { PageFooter } from "@/components/Page"
import { PickerSheet } from "@/components/PickerSheet"
import { SplitSheet } from "@/components/SplitSheet"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { categoryPicksQuery, useMe } from "@/lib/api"
import { categories } from "@/lib/categories"
import { today } from "@/lib/dates"
import { getLastCurrency, impactOn, setLastCurrency } from "@/lib/expenses"
import { formatAmountText, formatMoney, nameOfCurrency, parseAmount, symbolOf } from "@/lib/money"
import { firstName } from "@/lib/people"
import { draftFromShares, emptySplit, resolveSplit, type SplitDraft } from "@/lib/split"

/** A friend or a group, and everyone who can take part in an expense there. */
export interface Place {
  readonly key: string
  readonly name: string
  readonly place: ExpensePlace
  /** You come first. */
  readonly people: ReadonlyArray<Person>
}

const startCurrency = (): Currency =>
  Option.getOrElse(Schema.decodeUnknownOption(Currency)(getLastCurrency()), () => "INR" as const)

type OpenSheet = "place" | "category" | "paidBy" | "currency" | "split"

export function ExpenseForm({
  places,
  startPlace,
  expense,
  saving,
  notice,
  saveLabel,
  onSave,
  children,
}: {
  /** What can be chosen. Empty when editing, because the place never changes. */
  places: ReadonlyArray<Place>
  startPlace: Place | null
  /** The expense being edited. */
  expense?: Expense
  saving: boolean
  notice?: ReactNode
  saveLabel: string
  onSave: (save: {
    readonly id: ExpenseId
    readonly place: ExpensePlace
    readonly input: ExpenseInput
  }) => void
  /** Further actions. */
  children?: ReactNode
}) {
  const me = useMe()
  const { data: picks } = useSuspenseQuery(categoryPicksQuery)
  const amountRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLInputElement>(null)
  // Created once, so saving again after a lost connection adds nothing twice.
  const [id, setId] = useState(() => expense?.id ?? ExpenseId.make(crypto.randomUUID()))
  const [place, setPlace] = useState(startPlace)
  const [currency, setCurrency] = useState<Currency>(() => expense?.currency ?? startCurrency())
  const [amountText, setAmountText] = useState(
    expense === undefined ? "" : formatAmountText(expense.amount, expense.currency),
  )
  const [description, setDescription] = useState(expense?.description ?? "")
  const [pickedCategory, setPickedCategory] = useState<Category | null>(
    expense?.categoryPicked ? expense.category : null,
  )
  const [paidBy, setPaidBy] = useState<UserId>(expense?.paidBy ?? me.id)
  const [spentOn, setSpentOn] = useState(() => expense?.spentOn ?? today())
  const [split, setSplit] = useState<SplitDraft>(() =>
    expense === undefined || startPlace === null
      ? emptySplit
      : draftFromShares(
          expense,
          startPlace.people.map((person) => person.id),
        ),
  )
  const [sheet, setSheet] = useState<OpenSheet | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [changed, setChanged] = useState(false)

  const people = place?.people ?? []
  const category =
    pickedCategory ??
    // Opening an expense to change something else keeps its category.
    (expense !== undefined && description.trim() === expense.description
      ? expense.category
      : guessCategory(description, picks))
  const amount = parseAmount(amountText, currency) ?? 0
  const result = resolveSplit(split, {
    id,
    amount,
    currency,
    people: people.map((person) => person.id),
  })
  const problems = {
    place: place === null ? "Choose who it is with" : null,
    amount: amount > 0 ? null : "Enter an amount",
    description: description.trim() === "" ? "Add a description" : null,
    // Without an amount there is nothing to divide yet.
    split: place !== null && amount > 0 ? result.problem : null,
  }
  const shown = submitted
    ? problems
    : { place: null, amount: null, description: null, split: problems.split }

  const blocker = useBlocker({
    shouldBlockFn: () => changed,
    enableBeforeUnload: changed,
    withResolver: true,
  })

  /** Wraps a setter, so leaving the page asks first. */
  const edit =
    <A,>(set: (value: A) => void) =>
    (value: A) => {
      set(value)
      setChanged(true)
    }

  const choosePlace = (next: Place) => {
    if (next.key === place?.key) return
    setPlace(next)
    // An id that may already be in use elsewhere cannot move to another place.
    setId(ExpenseId.make(crypto.randomUUID()))
    setSplit(emptySplit)
    if (!next.people.some((person) => person.id === paidBy)) setPaidBy(me.id)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (problems.amount !== null) amountRef.current?.focus()
    else if (problems.description !== null) descriptionRef.current?.focus()
    if (place === null || result.split === null) return
    if (Object.values(problems).some((problem) => problem !== null)) return
    setLastCurrency(currency)
    onSave({
      id,
      place: place.place,
      input: {
        description: description.trim(),
        amount,
        currency,
        paidBy,
        spentOn,
        category,
        categoryPicked: pickedCategory !== null,
        split: result.split,
      },
    })
  }

  const openSplit = () => {
    if (amount > 0) return setSheet("split")
    setSubmitted(true)
    amountRef.current?.focus()
  }

  const nameOf = (person: Person) => (person.id === me.id ? "You" : firstName(person.name))
  const payer = people.find((person) => person.id === paidBy)
  const impact = impactOn(me.id, { amount, paidBy, shares: result.shares })

  return (
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col md:flex-none">
      <div className="flex flex-col gap-5 pb-4">
        {notice}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={expense !== undefined}
            onClick={() => setSheet("place")}
            className="flex h-11 max-w-full items-center gap-2 rounded-full bg-muted pr-3.5 pl-4 text-[15px] disabled:pr-4"
          >
            <span className="text-muted-foreground">With</span>
            <span className="min-w-0 truncate font-semibold">{place?.name ?? "Choose"}</span>
            {expense === undefined && <ChevronDownIcon className="size-4 shrink-0" />}
          </button>
          {shown.place && <Problem>{shown.place}</Problem>}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="flex w-full items-center justify-center gap-3">
            <button
              type="button"
              aria-label={`Currency: ${nameOfCurrency(currency)}`}
              onClick={() => setSheet("currency")}
              className="flex h-11 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-medium"
            >
              {symbolOf(currency) !== currency && <span>{symbolOf(currency)}</span>}
              {currency}
              <ChevronDownIcon className="size-4" />
            </button>
            <input
              ref={amountRef}
              aria-label="Amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder={formatAmountText(0, currency)}
              // biome-ignore lint/a11y/noAutofocus: the amount is why this page was opened
              autoFocus={expense === undefined && startPlace !== null}
              value={amountText}
              aria-invalid={shown.amount !== null}
              aria-describedby={shown.amount === null ? undefined : "amount-problem"}
              onChange={(event) => edit(setAmountText)(event.target.value)}
              // Long amounts become smaller, so they stay completely visible.
              className={`field-sizing-content max-w-[70%] min-w-24 bg-transparent font-semibold tracking-[-0.03em] tabular-nums outline-none placeholder:text-subtle-foreground/60 ${amountText.length > 13 ? "text-2xl" : amountText.length > 9 ? "text-4xl" : "text-5xl"}`}
            />
          </div>
          {shown.amount && <Problem id="amount-problem">{shown.amount}</Problem>}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="description">Description</Label>
          <Input
            id="description"
            ref={descriptionRef}
            placeholder="Seafood dinner"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={200}
            value={description}
            aria-invalid={shown.description !== null}
            aria-describedby={shown.description === null ? undefined : "description-problem"}
            onChange={(event) => edit(setDescription)(event.target.value)}
          />
          {shown.description && <Problem id="description-problem">{shown.description}</Problem>}
        </div>

        <Card>
          <ul className="divide-y px-4">
            <ChoiceRow label="Category" onClick={() => setSheet("category")}>
              <CategoryIcon category={category} size="small" />
              <span className="truncate">{categories[category].label}</span>
            </ChoiceRow>
            {place !== null && (
              <ChoiceRow label="Paid by" onClick={() => setSheet("paidBy")}>
                {payer && <UserAvatar person={payer} size={28} />}
                <span className="truncate">{payer && nameOf(payer)}</span>
              </ChoiceRow>
            )}
            <DateRow value={spentOn} onChange={edit(setSpentOn)} />
            {place !== null && (
              <ChoiceRow label="Split" onClick={openSplit} problem={shown.split}>
                <span className="truncate">
                  {shown.split ? "Fix the split" : describeSplit(split, people, me.id)}
                </span>
              </ChoiceRow>
            )}
          </ul>
        </Card>

        {amount > 0 && place !== null && result.problem === null && (
          <p className="text-center text-sm text-muted-foreground tabular-nums">
            {impact.type === "lent" && (
              <>
                You lend{" "}
                <b className="font-semibold text-owed">{formatMoney(impact.amount, currency)}</b> on
                this expense
              </>
            )}
            {impact.type === "borrowed" && (
              <>
                You borrow{" "}
                <b className="font-semibold text-owe">{formatMoney(impact.amount, currency)}</b> on
                this expense
              </>
            )}
            {impact.type === "ownCost" && "This is only for you, so no balance changes"}
            {impact.type === "notInvolved" && "You are not part of this expense"}
          </p>
        )}
      </div>

      {/* Only Save stays in reach on a phone. On a larger screen this comes last. */}
      {children !== undefined && <div className="grid md:order-last md:mt-3">{children}</div>}
      <PageFooter>
        <Button type="submit" size="lg" pending={saving}>
          {saving ? "Saving…" : saveLabel}
        </Button>
      </PageFooter>

      <PlaceSheet
        open={sheet === "place"}
        onOpenChange={() => setSheet(null)}
        places={places}
        selected={place}
        onSelect={edit(choosePlace)}
      />
      <PickerSheet
        open={sheet === "category"}
        onOpenChange={() => setSheet(null)}
        title="Category"
        sections={[
          {
            options: Category.literals.map((option) => ({
              key: option,
              label: categories[option].label,
              picture: <CategoryIcon category={option} />,
              selected: option === category,
              onSelect: () => edit(setPickedCategory)(option),
            })),
          },
        ]}
      />
      <PickerSheet
        open={sheet === "paidBy"}
        onOpenChange={() => setSheet(null)}
        title="Paid by"
        sections={[
          {
            options: people.map((person) => ({
              key: person.id,
              label: person.id === me.id ? "You" : person.name,
              picture: <UserAvatar person={person} />,
              selected: person.id === paidBy,
              onSelect: () => edit(setPaidBy)(person.id),
            })),
          },
        ]}
      />
      <PickerSheet
        open={sheet === "currency"}
        onOpenChange={() => setSheet(null)}
        title="Currency"
        search="Search currencies"
        sections={[
          {
            options: Currency.literals.map((code) => ({
              key: code,
              label: code,
              detail: nameOfCurrency(code),
              picture: (
                <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-muted text-sm font-medium">
                  {symbolOf(code)}
                </span>
              ),
              selected: code === currency,
              onSelect: () => edit(setCurrency)(code),
            })),
          },
        ]}
      />
      <SplitSheet
        open={sheet === "split"}
        onOpenChange={() => setSheet(null)}
        value={split}
        onChange={edit(setSplit)}
        people={people}
        paidBy={paidBy}
        expense={{ id, amount, currency }}
      />
      <ConfirmDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => open || blocker.reset?.()}
        title={expense === undefined ? "Discard this expense?" : "Discard your changes?"}
        action={{ label: "Discard", onSelect: () => blocker.proceed?.() }}
      >
        What you entered will not be saved.
      </ConfirmDialog>
    </form>
  )
}

const describeSplit = (split: SplitDraft, people: ReadonlyArray<Person>, me: UserId): string => {
  if (split.method === "percentage") return "By percentage"
  if (split.method === "custom") return "Custom amounts"
  const included = people.filter((person) => !split.leftOut.includes(person.id))
  const [only, ...others] = included
  if (only === undefined) return "Nobody"
  if (others.length > 0) return `Equally between ${included.length} people`
  return only.id === me ? "Only you" : `Only ${firstName(only.name)}`
}

function PlaceSheet({
  open,
  onOpenChange,
  places,
  selected,
  onSelect,
}: {
  open: boolean
  onOpenChange: () => void
  places: ReadonlyArray<Place>
  selected: Place | null
  onSelect: (place: Place) => void
}) {
  const optionsOf = (type: ExpensePlace["type"]) =>
    places
      .filter((option) => option.place.type === type)
      .map((option) => {
        const friend = type === "friend" ? option.people[1] : undefined
        return {
          key: option.key,
          label: option.name,
          detail:
            type === "group"
              ? `${option.people.length} ${option.people.length === 1 ? "member" : "members"}`
              : undefined,
          picture: friend ? (
            <UserAvatar person={friend} />
          ) : (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <UsersIcon className="size-[18px]" />
            </span>
          ),
          selected: option.key === selected?.key,
          onSelect: () => onSelect(option),
        }
      })
  return (
    <PickerSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Who is it with?"
      search="Search friends and groups"
      sections={[
        { title: "Friends", options: optionsOf("friend") },
        { title: "Groups", options: optionsOf("group") },
      ]}
    />
  )
}
