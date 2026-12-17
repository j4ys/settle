/** Dates of expenses have no time zone, so they are handled as `YYYY-MM-DD` text. */

const asUtc = (date: string) => new Date(`${date}T00:00:00Z`)

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })
  return (date: string) => formatter.format(asUtc(date))
}

/** `17 Dec 2026` */
export const formatDate = format({ day: "numeric", month: "short", year: "numeric" })
/** `17 Dec` */
export const formatDay = format({ day: "numeric", month: "short" })
/** `December 2026` */
export const formatMonth = format({ month: "long", year: "numeric" })
/** `December` */
export const formatMonthName = format({ month: "long" })
/** `Dec` */
export const formatShortMonth = format({ month: "short" })

/** Today where the user is, not in UTC. */
export const today = (now = new Date()): string =>
  [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-")

/** The month of `today` and the ones before it, oldest first, as `YYYY-MM`. */
export const monthsUntil = (today: string, count: number): ReadonlyArray<string> => {
  const [year = 0, month = 1] = today.split("-").map(Number)
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 7),
  )
}
