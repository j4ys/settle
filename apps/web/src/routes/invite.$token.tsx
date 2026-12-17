import { InviteToken } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option, Schema } from "effect"
import { UnlinkIcon } from "lucide-react"
import { toast } from "sonner"
import { BackHomeButton, IconCircle, Message, StandalonePage } from "@/components/Page"
import { SignInButton } from "@/components/SignInButton"
import { StandaloneErrorPage } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api, invitePreviewQuery, meQuery } from "@/lib/api"

const decodeToken = Schema.decodeUnknownOption(InviteToken)

export const Route = createFileRoute("/invite/$token")({
  loader: async ({ context, params }) => {
    const token = Option.getOrNull(decodeToken(params.token))
    await Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      token && context.queryClient.ensureQueryData(invitePreviewQuery(token)),
    ])
    return { token }
  },
  errorComponent: StandaloneErrorPage,
  component: InvitePage,
})

function InvitePage() {
  const { token } = Route.useLoaderData()
  return (
    <StandalonePage>{token === null ? <BrokenInvite /> : <Invite token={token} />}</StandalonePage>
  )
}

function BrokenInvite() {
  return (
    <Message
      picture={
        <IconCircle>
          <UnlinkIcon />
        </IconCircle>
      }
      title="This invite no longer works"
      actions={<BackHomeButton>Go to Settle</BackHomeButton>}
    >
      It may have expired, been used, or been cancelled. Ask your friend for a new link.
    </Message>
  )
}

function Invite({ token }: { token: InviteToken }) {
  const navigate = Route.useNavigate()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: preview } = useSuspenseQuery(invitePreviewQuery(token))

  const accept = useMutation({
    mutationFn: () => Effect.runPromise(api.invites.accept({ payload: { token } })),
    onSuccess: async () => {
      await navigate({ to: "/friends" })
      toast.success("You are now friends")
    },
  })

  if (preview === null) return <BrokenInvite />
  const { inviter } = preview
  const picture = (
    <div className="rounded-full border bg-card p-1.5">
      <UserAvatar person={inviter} size={104} />
    </div>
  )

  if (me === null) {
    return (
      <Message
        picture={picture}
        title={`${inviter.name} invited you to Settle`}
        actions={<SignInButton returnTo={`/invite/${token}`} inviteToken={token} />}
      >
        Settle keeps track of shared expenses. Sign in to accept.
      </Message>
    )
  }
  if (me.id === inviter.id) {
    return (
      <Message
        picture={picture}
        title="This is your own invite"
        actions={<BackHomeButton>Go to Settle</BackHomeButton>}
      >
        Send this link to the friend you want to invite. It works once.
      </Message>
    )
  }
  return (
    <Message
      picture={picture}
      title={`${inviter.name} wants to be friends`}
      actions={
        <>
          <Button size="lg" pending={accept.isPending} onClick={() => accept.mutate()}>
            {accept.isPending ? "Accepting…" : "Accept"}
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">Not now</Link>
          </Button>
        </>
      }
    >
      Friends can share expenses with each other.
    </Message>
  )
}
