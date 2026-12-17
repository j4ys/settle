import { AlertDialog } from "radix-ui"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { overlayClasses } from "@/components/ui/sheet"

interface Props {
  /** Opens the dialog. Leave it out to control `open` yourself. */
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title: string
  children?: ReactNode
  /** Names what happens, never "OK". Leave it out when there is nothing to confirm. */
  action?: { readonly label: string; readonly onSelect: () => void }
  destructive?: boolean
}

/** Asks before doing something, or explains why it cannot be done yet. */
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  title,
  children,
  action,
  destructive = true,
}: Props) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger !== undefined && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlayClasses} />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-3rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[1.5rem] bg-popover p-6 text-popover-foreground shadow-xl outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
          <AlertDialog.Title className="text-lg font-semibold [overflow-wrap:anywhere]">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="mt-2 text-sm leading-normal text-muted-foreground">{children}</div>
          </AlertDialog.Description>
          <div className="mt-5 grid auto-cols-fr grid-flow-col gap-2.5">
            {action === undefined ? (
              <AlertDialog.Cancel asChild>
                <Button>Close</Button>
              </AlertDialog.Cancel>
            ) : (
              <>
                <AlertDialog.Cancel asChild>
                  <Button variant="outline">Cancel</Button>
                </AlertDialog.Cancel>
                <AlertDialog.Action asChild>
                  <Button
                    variant={destructive ? "destructive" : "default"}
                    className="px-3"
                    onClick={action.onSelect}
                  >
                    {action.label}
                  </Button>
                </AlertDialog.Action>
              </>
            )}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
