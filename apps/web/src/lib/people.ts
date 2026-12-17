/** Used where the full name is already on screen, as in "You owe Ben". */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name

export const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")

/** "Ben", "Ben and Chen", "Ben, Chen and Diego" */
export const listNames = (names: ReadonlyArray<string>): string =>
  new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names)

/** Matches any part of a name, ignoring case and accents. */
export const matchesSearch = (name: string, search: string): boolean => {
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  return plain(name).includes(plain(search.trim()))
}
