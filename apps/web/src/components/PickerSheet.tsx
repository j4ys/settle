import { CheckIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { SearchField } from "@/components/PeoplePicker"
import { Sheet } from "@/components/ui/sheet"
import { matchesSearch } from "@/lib/people"

export interface Option {
  readonly key: string
  readonly label: string
  /** Also found by the search, such as "Indian Rupee" for INR. */
  readonly detail?: string
  readonly picture?: ReactNode
  readonly selected: boolean
  readonly onSelect: () => void
}

export interface OptionSection {
  readonly title?: string
  readonly options: ReadonlyArray<Option>
}

/** A list where you pick one thing, which also closes it. */
export function PickerSheet({
  open,
  onOpenChange,
  title,
  search: searchLabel,
  sections,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Leave it out for short lists. */
  search?: string
  sections: ReadonlyArray<OptionSection>
}) {
  const [search, setSearch] = useState("")
  const change = (next: boolean) => {
    setSearch("")
    onOpenChange(next)
  }
  const found = sections
    .map(({ title, options }) => ({
      title,
      options: options.filter((option) =>
        matchesSearch(`${option.label} ${option.detail ?? ""}`, search),
      ),
    }))
    .filter(({ options }) => options.length > 0)

  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title={title}
      top={searchLabel && <SearchField label={searchLabel} value={search} onChange={setSearch} />}
    >
      {found.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nothing found for “{search.trim()}”.
        </p>
      )}
      {found.map(({ title, options }) => (
        <section key={title ?? ""} className="not-first:mt-4">
          {title !== undefined && (
            <h3 className="text-[13px] font-medium text-muted-foreground">{title}</h3>
          )}
          <ul className="divide-y">
            {options.map((option) => (
              <li key={option.key}>
                <button
                  type="button"
                  aria-pressed={option.selected}
                  onClick={() => {
                    option.onSelect()
                    change(false)
                  }}
                  className="flex min-h-15 w-full items-center gap-3 py-2 text-left"
                >
                  {option.picture}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{option.label}</span>
                    {option.detail !== undefined && (
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {option.detail}
                      </span>
                    )}
                  </span>
                  {option.selected && <CheckIcon className="size-5 shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  )
}
