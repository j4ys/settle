import { cn } from "cn"
import { XIcon } from "lucide-react"
import { Dialog } from "radix-ui"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"

export const overlayClasses =
  "fixed inset-0 z-50 bg-black/45 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 dark:bg-black/65"

const contentClasses =
  "fixed z-50 flex flex-col bg-popover text-popover-foreground outline-none data-open:animate-in data-closed:animate-out md:top-1/2 md:left-1/2 md:w-full md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-sheet md:shadow-xl md:data-open:fade-in-0 md:data-closed:fade-out-0 dark:bg-[#1a1a1c]"

/** Slides up from the bottom of a phone. A dialog on a larger screen. */
export function Sheet({
  open,
  onOpenChange,
  title,
  top,
  footer,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  /** Stays in place above the part that scrolls. */
  top?: ReactNode
  /** Stays in place below it. */
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayClasses} />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            contentClasses,
            "max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[85svh] max-md:rounded-t-sheet max-md:data-open:slide-in-from-bottom max-md:data-closed:slide-out-to-bottom md:max-h-[85svh]",
          )}
        >
          <div className="flex flex-col gap-3 px-5 pt-4">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
              <Dialog.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close" className="-mr-2.5">
                  <XIcon className="size-5" />
                </Button>
              </Dialog.Close>
            </div>
            {top}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">
            {children}
          </div>
          {footer !== undefined && (
            <div className="flex flex-col gap-3 border-t px-5 pt-3 pb-7 md:pb-5">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Covers a whole phone. A dialog on a larger screen. */
export function FullScreen({
  open,
  onOpenChange,
  title,
  className,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={overlayClasses} />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            contentClasses,
            "bg-background max-md:inset-0 md:min-h-[600px] md:overflow-hidden dark:bg-background",
            className,
          )}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export const FullScreenClose = Dialog.Close
