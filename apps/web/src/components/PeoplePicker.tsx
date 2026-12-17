import type { Person, UserId } from "@settle/domain"
import { Link } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"
import { useState } from "react"
import { CheckMark } from "@/components/CheckMark"
import { UserAvatar } from "@/components/UserAvatar"
import { Input } from "@/components/ui/input"
import { matchesSearch } from "@/lib/people"

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-subtle-foreground" />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        className="h-12 pl-11"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        // Enter would otherwise send the form around it.
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
      />
    </div>
  )
}

/** Friends with checkboxes, and a search. */
export function PeoplePicker({
  people,
  members = [],
  selected,
  onChange,
}: {
  people: ReadonlyArray<Person>
  /** Already in the group: shown, but not selectable. */
  members?: ReadonlyArray<UserId>
  selected: ReadonlyArray<UserId>
  onChange: (selected: ReadonlyArray<UserId>) => void
}) {
  const [search, setSearch] = useState("")
  const found = people.filter((person) => matchesSearch(person.name, search))
  return (
    <div className="flex flex-col gap-2">
      <SearchField label="Search friends" value={search} onChange={setSearch} />
      {found.length === 0 && (
        <p className="py-6 text-center text-sm leading-normal text-muted-foreground">
          No friend called “{search.trim()}”.{" "}
          <Link to="/add" className="font-medium text-foreground underline underline-offset-2">
            Add friend
          </Link>
        </p>
      )}
      <ul className="divide-y">
        {found.map((person) => {
          const isMember = members.includes(person.id)
          const isSelected = selected.includes(person.id)
          return (
            <li key={person.id}>
              <label
                htmlFor={`pick-${person.id}`}
                className={`flex min-h-16 items-center gap-3 ${isMember ? "opacity-60" : "cursor-pointer"}`}
              >
                <UserAvatar person={person} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                  {person.name}
                </span>
                {isMember ? (
                  <span className="text-[13px] text-muted-foreground">In the group</span>
                ) : (
                  <CheckMark
                    id={`pick-${person.id}`}
                    checked={isSelected}
                    onChange={() =>
                      onChange(
                        isSelected
                          ? selected.filter((id) => id !== person.id)
                          : [...selected, person.id],
                      )
                    }
                  />
                )}
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
