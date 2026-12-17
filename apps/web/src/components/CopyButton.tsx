import { CheckIcon, CopyIcon } from "lucide-react"
import { type ComponentProps, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export function CopyButton({
  text,
  copied,
  children,
  variant,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick"> & {
  text: string
  /** The message afterwards, such as "Link copied". */
  copied: string
}) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(false), 2000)
    return () => clearTimeout(timer)
  }, [done])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      toast.success(copied)
    } catch {
      toast.error("Could not copy. Select the text and copy it yourself.")
    }
  }

  return (
    <Button variant={done ? "outline" : variant} onClick={copy} {...props}>
      {done ? <CheckIcon className="text-owed" /> : <CopyIcon />}
      {done ? <span className="text-owed">Copied</span> : children}
    </Button>
  )
}
