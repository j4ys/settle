import type { Category } from "@settle/domain"
import { cn } from "cn"
import { categories } from "@/lib/categories"

/** Only for looks: the name of the category is always next to it. */
export function CategoryIcon({
  category,
  size = "normal",
}: {
  category: Category
  size?: "small" | "normal"
}) {
  const { icon: Icon } = categories[category]
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-muted",
        size === "small" ? "size-7 rounded-lg" : "size-10 rounded-xl",
      )}
    >
      <Icon aria-hidden className={size === "small" ? "size-4" : "size-[18px]"} />
    </span>
  )
}
