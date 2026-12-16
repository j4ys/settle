import type { Person } from "@settle/domain"
import type { ReactNode } from "react"
import { UserAvatar } from "@/components/UserAvatar"

export function PersonRow({ person, children }: { person: Person; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <UserAvatar name={person.name} image={person.image} />
      <span className="min-w-0 flex-1 truncate">{person.name}</span>
      <div className="flex shrink-0 gap-2">{children}</div>
    </div>
  )
}
