import type { Category, Currency, GroupRef, Spending } from "@settle/domain"

/** The currencies you spent in, with the one used most often first. */
export const currenciesOf = (
  rows: ReadonlyArray<Pick<Spending, "currency"> & { readonly expenses?: number }>,
): ReadonlyArray<Currency> => {
  const uses = new Map<Currency, number>()
  for (const { currency, expenses = 1 } of rows) {
    uses.set(currency, (uses.get(currency) ?? 0) + expenses)
  }
  return [...uses].sort((a, b) => b[1] - a[1]).map(([currency]) => currency)
}

/** One-to-one expenses share one place, because the chart is about groups. */
export type PlaceFilter = GroupRef["id"] | "oneToOne"
export const placeOf = (row: { readonly group: GroupRef | null }): PlaceFilter =>
  row.group?.id ?? "oneToOne"
export const placeName = (row: { readonly group: GroupRef | null }): string =>
  row.group?.name ?? "One-to-one"

export interface Part<K> {
  readonly key: K
  readonly name: string
  readonly amount: number
}

/** Adds up amounts under the same key, largest first. */
const partsOf = <K>(
  rows: ReadonlyArray<Spending>,
  describe: (row: Spending) => { readonly key: K; readonly name: string },
): ReadonlyArray<Part<K>> => {
  const parts = new Map<K, Part<K>>()
  for (const row of rows) {
    const { key, name } = describe(row)
    parts.set(key, { key, name, amount: (parts.get(key)?.amount ?? 0) + row.amount })
  }
  return [...parts.values()].sort((a, b) => b.amount - a.amount)
}

export const byCategory = (rows: ReadonlyArray<Spending>, nameOf: (category: Category) => string) =>
  partsOf(rows, ({ category }) => ({ key: category, name: nameOf(category) }))

export const byPlace = (rows: ReadonlyArray<Spending>) =>
  partsOf(rows, (row) => ({ key: placeOf(row), name: placeName(row) }))

export const sumOf = (rows: ReadonlyArray<{ readonly amount: number }>): number =>
  rows.reduce((sum, { amount }) => sum + amount, 0)
