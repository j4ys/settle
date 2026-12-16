import { INVITE_REQUIRED } from "@settle/domain"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { Schema } from "effect"
import { CenteredPage } from "@/components/CenteredPage"
import { SignInButton } from "@/components/SignInButton"
import { meQuery } from "@/lib/api"

const Search = Schema.Struct({
  /** Where to go after signing in. */
  redirect: Schema.optional(Schema.String),
  /** Set by the server when signing in fails. */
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
  return (
    <CenteredPage title="Settle" description="Share expenses with friends and groups.">
      {search.error !== undefined && (
        <p role="alert" className="text-sm text-destructive">
          {search.error === INVITE_REQUIRED
            ? "You need an invite to join. Ask a friend who uses Settle for a link, and open that link to sign up."
            : "Signing in did not work. Please try again."}
        </p>
      )}
      <SignInButton returnTo={safePath(search.redirect)} />
    </CenteredPage>
  )
}
