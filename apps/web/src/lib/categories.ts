import type { Category } from "@settle/domain"
import {
  ClapperboardIcon,
  HeartPulseIcon,
  HouseIcon,
  type LucideIcon,
  PlaneIcon,
  PlugIcon,
  ShapesIcon,
  ShoppingBagIcon,
  ShoppingBasketIcon,
  UtensilsIcon,
} from "lucide-react"

export const categories: Record<Category, { readonly label: string; readonly icon: LucideIcon }> = {
  food: { label: "Food", icon: UtensilsIcon },
  groceries: { label: "Groceries", icon: ShoppingBasketIcon },
  travel: { label: "Travel", icon: PlaneIcon },
  rent: { label: "Rent", icon: HouseIcon },
  bills: { label: "Bills", icon: PlugIcon },
  shopping: { label: "Shopping", icon: ShoppingBagIcon },
  entertainment: { label: "Entertainment", icon: ClapperboardIcon },
  health: { label: "Health", icon: HeartPulseIcon },
  other: { label: "Other", icon: ShapesIcon },
}
