import { type FriendCode, formatFriendCode, parseFriendCode } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option } from "effect"
import { SearchXIcon, UserPlusIcon } from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"
import { BackHomeButton, IconCircle, Message, Page } from "@/components/Page"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { api, lookupQuery } from "@/lib/api"

/** Where a friend's QR code leads. */
export const Route = createFileRoute("/_app/add/$code")({
  loader: async ({ context, params }) => {
    const code = Option.getOrNull(parseFriendCode(params.code))
    if (code !== null) await context.queryClient.ensureQueryData(lookupQuery(code))
    return { code }
  },
  component: FoundPage,
})

function FoundPage() {
  const { code } = Route.useLoaderData()
  return (
    <Page title="Add friend" back={{ label: "Add friend", link: { to: "/add" } }}>
      <div className="flex flex-1 flex-col pb-9 md:flex-none">
        {code === null ? <NobodyFound /> : <Found code={code} />}
      </div>
    </Page>
  )
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-full bg-muted px-3 py-1 font-mono text-[13px] tracking-widest text-muted-foreground">
      {children}
    </code>
  )
}

function NobodyFound({ code }: { code?: FriendCode }) {
  return (
    <Message
      picture={
        <IconCircle>
          <SearchXIcon />
        </IconCircle>
      }
      title="Nobody has this code"
      detail={code && <Code>{formatFriendCode(code)}</Code>}
      actions={
        <Button asChild size="lg">
          <Link to="/add">Try another code</Link>
        </Button>
      }
    >
      Check it with your friend. They may have replaced it with a new one.
    </Message>
  )
}

const explanations = {
  none: "They will need to accept before you are friends.",
  self: "This is your own code.",
  friends: "You are already friends.",
  requestReceived: "They already asked to be your friend.",
  requestSent: "You have sent a request. They have not answered yet.",
}

function Found({ code }: { code: FriendCode }) {
  const navigate = Route.useNavigate()
  const { data } = useSuspenseQuery(lookupQuery(code))

  const send = useMutation({
    mutationFn: () => Effect.runPromise(api.friends.sendRequest({ payload: { friendCode: code } })),
    onSuccess: async ({ outcome }) => {
      await navigate({ to: "/friends" })
      toast.success(outcome === "friends" ? "You are now friends" : "Request sent")
    },
  })

  if (data === null) return <NobodyFound code={code} />
  const { person, relationship } = data
  const canAdd = relationship === "none" || relationship === "requestReceived"

  return (
    <Message
      picture={<UserAvatar person={person} size={104} />}
      title={person.name}
      detail={<Code>{formatFriendCode(code)}</Code>}
      actions={
        canAdd ? (
          <Button size="lg" pending={send.isPending} onClick={() => send.mutate()}>
            {!send.isPending && relationship === "none" && <UserPlusIcon />}
            {relationship === "requestReceived" ? "Accept" : "Send friend request"}
          </Button>
        ) : (
          <BackHomeButton />
        )
      }
    >
      {explanations[relationship]}
    </Message>
  )
}
