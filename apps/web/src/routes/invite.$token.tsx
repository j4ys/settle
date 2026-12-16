import { InviteToken } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option, Schema } from "effect"
import { toast } from "sonner"
import { CenteredPage } from "@/components/CenteredPage"
import { SignInButton } from "@/components/SignInButton"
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
  component: InvitePage,
})

function InvitePage() {
  const { token } = Route.useLoaderData()
  return token === null ? <BrokenInvite /> : <Invite token={token} />
}

function BrokenInvite() {
  return (
    <CenteredPage
      title="This invite no longer works"
      description="It may have expired, been used, or been cancelled. Ask your friend for a new link."
    >
      <Button asChild variant="outline">
        <Link to="/">Go to Settle</Link>
      </Button>
    </CenteredPage>
  )
}

function Invite({ token }: { token: InviteToken }) {
  const navigate = Route.useNavigate()
  const { data: me } = useSuspenseQuery(meQuery)
  const { data: preview } = useSuspenseQuery(invitePreviewQuery(token))

  const accept = useMutation({
    mutationFn: () => Effect.runPromise(api.invites.accept({ payload: { token } })),
    onSuccess: async () => {
      await navigate({ to: "/" })
      toast.success("You are now friends")
    },
  })

  if (preview === null) return <BrokenInvite />
  const { inviter } = preview

  if (me === null) {
    return (
      <CenteredPage
        title={`${inviter.name} invited you to Settle`}
        description="Settle keeps track of shared expenses. Sign in to accept."
      >
        <SignInButton returnTo={`/invite/${token}`} inviteToken={token} />
      </CenteredPage>
    )
  }
  if (me.id === inviter.id) {
    return (
      <CenteredPage
        title="This is your own invite"
        description="Send this link to the friend you want to invite. It works once."
      >
        <Button asChild variant="outline">
          <Link to="/">Go to Settle</Link>
        </Button>
      </CenteredPage>
    )
  }
  return (
    <CenteredPage
      title={`${inviter.name} wants to be friends`}
      description="Friends can share expenses with each other."
    >
      <Button onClick={() => accept.mutate()} disabled={accept.isPending || accept.isSuccess}>
        Accept
      </Button>
      <Button asChild variant="outline">
        <Link to="/">Not now</Link>
      </Button>
    </CenteredPage>
  )
}
