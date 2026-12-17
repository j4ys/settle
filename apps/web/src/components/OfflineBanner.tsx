import { WifiOffIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

const subscribe = (onChange: () => void) => {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  if (online) return null
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 bg-muted px-4 py-2.5 text-[13px] text-muted-foreground"
    >
      <WifiOffIcon className="size-4 shrink-0" />
      You are offline. Changes cannot be saved.
    </p>
  )
}
