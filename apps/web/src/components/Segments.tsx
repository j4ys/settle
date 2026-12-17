import { cn } from "cn"
import { RadioGroup } from "radix-ui"

/** A row of choices where exactly one is picked. */
export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
  strong = false,
}: {
  label: string
  value: T
  options: ReadonlyArray<{ readonly value: T; readonly label: string }>
  onChange: (value: T) => void
  /** Fills the picked one with the main colour. */
  strong?: boolean
}) {
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className="grid auto-cols-fr grid-flow-col rounded-full bg-muted p-1 dark:bg-[#242427]"
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            "h-10 rounded-full text-sm font-medium text-muted-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring",
            strong
              ? "data-[state=checked]:bg-primary data-[state=checked]:font-semibold data-[state=checked]:text-primary-foreground"
              : "data-[state=checked]:bg-card data-[state=checked]:text-foreground data-[state=checked]:shadow-sm dark:data-[state=checked]:bg-[#34343a]",
          )}
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
