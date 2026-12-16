import { CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export function CopyButton({ text, label }: { text: string; label: string }) {
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => toast.success("Copied"),
      () => toast.error("Could not copy. Select the text and copy it yourself."),
    )

  return (
    <Button variant="outline" onClick={copy}>
      <CopyIcon />
      {label}
    </Button>
  )
}
