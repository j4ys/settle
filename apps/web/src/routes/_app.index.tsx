import { formatFriendCode } from "@settle/domain"
import { createFileRoute } from "@tanstack/react-router"
import { CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const Route = createFileRoute("/_app/")({ component: HomePage })

function HomePage() {
  const { me } = Route.useRouteContext()
  const code = formatFriendCode(me.friendCode)

  const copyCode = () =>
    navigator.clipboard.writeText(code).then(
      () => toast.success("Friend code copied"),
      () => toast.error("Could not copy the code"),
    )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <UserAvatar name={me.name} image={me.image} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate font-medium">{me.name}</h1>
          <p className="truncate text-sm text-muted-foreground">{me.email}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Your friend code</CardTitle>
          <CardDescription>Friends will use this code to find you.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <code className="text-2xl tracking-wider">{code}</code>
          <Button variant="outline" onClick={copyCode}>
            <CopyIcon />
            Copy
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
