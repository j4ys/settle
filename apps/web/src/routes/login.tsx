import { createFileRoute, redirect } from "@tanstack/react-router"
import { Schema } from "effect"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { meQuery } from "@/lib/api"
import { authClient } from "@/lib/auth"

const Search = Schema.Struct({
  /** Where to go after signing in. */
  redirect: Schema.optional(Schema.String),
  /** Set by Better Auth when signing in with Google fails. */
  error: Schema.optional(Schema.String),
})

/** Only allows paths within this site, so a crafted link cannot send people elsewhere. */
const safePath = (path: string | undefined): string => {
  if (path === undefined) return "/"
  const url = URL.parse(path, window.location.origin)
  return url?.origin === window.location.origin ? url.pathname + url.search + url.hash : "/"
}

export const Route = createFileRoute("/login")({
  validateSearch: Schema.toStandardSchemaV1(Search),
  beforeLoad: async ({ context, search }) => {
    if (await context.queryClient.ensureQueryData(meQuery)) {
      throw redirect({ href: safePath(search.redirect) })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  const [pending, setPending] = useState(false)

  const signIn = async () => {
    setPending(true)
    // On success the browser leaves for Google, so `pending` stays on.
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: safePath(search.redirect),
      errorCallbackURL: "/login",
    })
    if (error) {
      toast.error("Could not reach Google. Please try again.")
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>Settle</h1>
          </CardTitle>
          <CardDescription>Share expenses with friends and groups.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {search.error !== undefined && (
            <p role="alert" className="text-sm text-destructive">
              Signing in did not work. Please try again.
            </p>
          )}
          <Button onClick={signIn} disabled={pending}>
            Continue with Google
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
