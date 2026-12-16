import { type FriendCode, parseFriendCode } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect, Option } from "effect"
import { toast } from "sonner"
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
  return code === null ? <NobodyFound /> : <Found code={code} />
}

function NobodyFound() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <h1 className="text-lg font-medium">Nobody has that code</h1>
      <p className="text-muted-foreground">
        Check it with your friend. They may have replaced it with a new one.
      </p>
      <Button asChild variant="outline">
        <Link to="/add">Try another code</Link>
      </Button>
    </div>
  )
}

function Found({ code }: { code: FriendCode }) {
  const navigate = Route.useNavigate()
  const { data } = useSuspenseQuery(lookupQuery(code))

  const send = useMutation({
    mutationFn: () => Effect.runPromise(api.friends.sendRequest({ payload: { friendCode: code } })),
    onSuccess: async ({ outcome }) => {
      await navigate({ to: "/" })
      toast.success(outcome === "friends" ? "You are now friends" : "Request sent")
    },
  })

  if (data === null) return <NobodyFound />
  const { person, relationship } = data
  const canAdd = relationship === "none" || relationship === "requestReceived"

  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <UserAvatar name={person.name} image={person.image} size="lg" />
      <h1 className="text-lg font-medium">{person.name}</h1>
      <p className="text-muted-foreground">
        {
          {
            none: "They will need to accept before you are friends.",
            self: "This is your own code.",
            friends: "You are already friends.",
            requestReceived: "They already asked to be your friend.",
            requestSent: "You have sent a request. They have not answered yet.",
          }[relationship]
        }
      </p>
      {canAdd ? (
        <Button onClick={() => send.mutate()} disabled={send.isPending || send.isSuccess}>
          {relationship === "requestReceived" ? "Accept" : "Send friend request"}
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link to="/">Go to friends</Link>
        </Button>
      )}
    </div>
  )
}
