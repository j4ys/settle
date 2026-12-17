import { CircleAlertIcon, CheckIcon } from "lucide-react"
import { Toaster as Sonner } from "sonner"

/** Dark pills in the light theme and the other way round, above the bottom bar. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      offset={32}
      mobileOffset={{ bottom: 112, left: 0, right: 0 }}
      icons={{
        success: <CheckIcon className="size-[18px] text-emerald-400 dark:text-emerald-700" />,
        error: <CircleAlertIcon className="size-[18px]" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          // The library makes these as wide as the screen. They let taps through,
          // because they can cover a button.
          toast:
            "pointer-events-none inset-x-0! mx-auto! flex w-fit! max-w-[calc(100%-2.5rem)] items-center gap-2.5 rounded-[1.5rem] px-5 py-3 text-sm font-medium shadow-lg",
          success: "bg-primary text-primary-foreground",
          error:
            "bg-red-50 text-red-800 ring-1 ring-red-200 dark:bg-[#2a1a1a] dark:text-[#f8c4c4] dark:ring-[#4a2626]",
        },
      }}
    />
  )
}
