import type { Person } from "@settle/domain"
import { cn } from "cn"
import { MonsterFace } from "@/components/MonsterFace"
import type { Mood } from "@/lib/home"

const sizes = {
  28: "size-7",
  32: "size-8",
  36: "size-9",
  40: "size-10",
  44: "size-11",
  56: "size-14",
  64: "size-16",
  72: "size-18",
  104: "size-26",
}

/** Everyone is a monster. Nobody's photo from Google is shown. */
export function UserAvatar({
  person,
  size = 40,
  mood,
  className,
}: {
  person: Pick<Person, "id">
  size?: keyof typeof sizes
  mood?: Mood
  className?: string
}) {
  return (
    <span className={cn("block shrink-0 overflow-hidden rounded-full", sizes[size], className)}>
      <MonsterFace id={person.id} mood={mood} className="size-full" />
    </span>
  )
}

const MAX_IN_STACK = 4

export function AvatarStack({
  people,
  on = "background",
}: {
  people: ReadonlyArray<Person>
  /** What it is drawn on, so the rings around the pictures blend in. */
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
