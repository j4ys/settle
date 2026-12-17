import { INVITE_REQUIRED } from "@settle/domain"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { Schema } from "effect"
import { InfoIcon } from "lucide-react"
import { Notice } from "@/components/Card"
import { LogoMark } from "@/components/Logo"
import { StandalonePage } from "@/components/Page"
import { SignInButton } from "@/components/SignInButton"
import { StandaloneErrorPage } from "@/components/StatusPages"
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
  errorComponent: StandaloneErrorPage,
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  return (
    <StandalonePage showLogo={false}>
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <LogoMark className="h-10" />
        <h1 className="mt-4 text-4xl font-semibold tracking-[-0.03em]">Settle</h1>
        <p className="mt-3 text-base text-muted-foreground">
          Share expenses with friends and groups
        </p>
      </div>
      <div className="flex flex-col gap-3.5">
        {search.error !== undefined && (
          <div role="alert">
            <Notice icon={<InfoIcon />}>
              {search.error === INVITE_REQUIRED
                ? "You need an invite to join. Ask a friend who uses Settle for a link, and open that link to sign up."
                : "Signing in did not work. Please try again."}
            </Notice>
          </div>
        )}
        <SignInButton returnTo={safePath(search.redirect)} />
        {search.error === undefined && (
          <p className="text-center text-xs text-subtle-foreground">
            New here? You need an invite link from a friend.
          </p>
        )}
      </div>
    </StandalonePage>
  )
}
