import { CheckIcon } from "lucide-react"

/** A checkbox. Put it in a label, so the whole row can be tapped. */
export function CheckMark({
  id,
  checked,
  onChange,
}: {
  /** For the label of the row. */
  id?: string
  checked: boolean
  onChange: () => void
}) {
  return (
    <span className="relative flex size-6 shrink-0">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="peer size-6 cursor-pointer appearance-none rounded-[7px] border-[1.5px] border-subtle-foreground outline-none checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      <CheckIcon className="pointer-events-none invisible absolute inset-1 size-4 stroke-3 text-primary-foreground peer-checked:visible" />
    </span>
  )
}
