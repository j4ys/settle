import type { Person } from "@settle/domain"
import { cn } from "cn"
import { Avatar } from "radix-ui"
import { initials } from "@/lib/people"

const colors = [
  "bg-[#ede9fe] text-[#5b21b6] dark:bg-[#39324a] dark:text-[#d6ccff]",
  "bg-[#dbeafe] text-[#1e40af] dark:bg-[#2b3a55] dark:text-[#bfd3ff]",
  "bg-[#e0f2fe] text-[#075985] dark:bg-[#233340] dark:text-[#a5d8f3]",
  "bg-[#fce7f3] text-[#9d174d] dark:bg-[#4a2b3a] dark:text-[#f9c4d9]",
  "bg-[#ffedd5] text-[#9a3412] dark:bg-[#3a2f24] dark:text-[#f5c99b]",
]

/** The same person has the same colour everywhere. */
const colorFor = (id: string) => colors[Number.parseInt(id.slice(-4), 16) % colors.length]

const sizes = {
  28: "size-7 text-[10px]",
  32: "size-8 text-[11px]",
  36: "size-9 text-xs",
  40: "size-10 text-[13px]",
  44: "size-11 text-[15px]",
  56: "size-14 text-[17px]",
  64: "size-16 text-[21px]",
  72: "size-18 text-[22px]",
  104: "size-26 text-4xl",
}

export function UserAvatar({
  person,
  size = 40,
  className,
}: {
  person: Pick<Person, "id" | "name" | "image">
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <Avatar.Root
      className={cn(
        "flex shrink-0 overflow-hidden rounded-full select-none",
        sizes[size],
        className,
      )}
    >
      {person.image !== null && (
        // Google refuses to serve profile pictures to some referring sites.
        <Avatar.Image
          src={person.image}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
      )}
      <Avatar.Fallback
        aria-hidden
        className={cn(
          "flex size-full items-center justify-center font-semibold",
          colorFor(person.id),
        )}
      >
        {initials(person.name)}
      </Avatar.Fallback>
    </Avatar.Root>
  )
}

const MAX_IN_STACK = 4

export function AvatarStack({
  people,
  on = "background",
}: {
  people: ReadonlyArray<Person>
  /** What it is drawn on, so the rings around the photos blend in. */
  on?: "background" | "card"
}) {
  const shown = people.length > MAX_IN_STACK ? people.slice(0, MAX_IN_STACK - 1) : people
  const ring = on === "card" ? "ring-card" : "ring-background"
  return (
    <span className="flex items-center -space-x-1">
      {shown.map((person) => (
        <UserAvatar key={person.id} person={person} size={28} className={cn("ring-2", ring)} />
      ))}
      {shown.length < people.length && (
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-full bg-muted text-[10px] font-semibold ring-2",
            ring,
          )}
        >
          +{people.length - shown.length}
        </span>
      )}
    </span>
  )
}
