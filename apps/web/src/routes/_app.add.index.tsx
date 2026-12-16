import { formatFriendCode, type InviteId, parseFriendCode } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { DateTime, Effect, Option } from "effect"
import { ScanLineIcon } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import { ConfirmButton } from "@/components/ConfirmButton"
import { CopyButton } from "@/components/CopyButton"
import { QrScanner } from "@/components/QrScanner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, invitesQuery, useMe } from "@/lib/api"

export const Route = createFileRoute("/_app/add/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(invitesQuery),
  component: AddFriendPage,
})

function AddFriendPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-medium">Add a friend</h1>
      <InviteCard />
      <FindCard />
      <MyCodeCard />
    </div>
  )
}

const formatDate = (date: DateTime.Utc) =>
  DateTime.toDate(date).toLocaleDateString(undefined, { dateStyle: "medium" })

function InviteCard() {
  const { data: invites } = useSuspenseQuery(invitesQuery)
  const create = useMutation({
    mutationFn: () => Effect.runPromise(api.invites.create()),
  })
  const revoke = useMutation({
    mutationFn: (id: InviteId) => Effect.runPromise(api.invites.revoke({ params: { id } })),
  })

  // Stop showing the new link once it has been used or cancelled.
  const created = invites.some((invite) => invite.id === create.data?.invite.id)
    ? create.data
    : undefined
  const link = created && `${window.location.origin}/invite/${created.token}`

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite someone new</CardTitle>
        <CardDescription>
          They need a link to join Settle. Each link works for one person and lasts 7 days.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {link !== undefined && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="invite-link">Copy this link now. It will not be shown again.</Label>
            <div className="flex gap-2">
              <Input
                id="invite-link"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
              <CopyButton text={link} label="Copy" />
            </div>
          </div>
        )}
        <Button
          className="self-start"
          variant={link === undefined ? "default" : "outline"}
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          {link === undefined ? "Create invite link" : "Create another link"}
        </Button>
        {invites.length > 0 && (
          <section className="flex flex-col gap-1">
            <h2 className="text-sm font-medium text-muted-foreground">Open invites</h2>
            <ul className="divide-y">
              {invites.map((invite) => (
                <li key={invite.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="text-sm">
                    <div>Expires {formatDate(invite.expiresAt)}</div>
                    <div className="text-muted-foreground">
                      {invite.claimed
                        ? "Someone signed up with it, but has not accepted yet"
                        : `Created ${formatDate(invite.createdAt)}, not used yet`}
                    </div>
                  </div>
                  <ConfirmButton
                    label="Revoke"
                    title="Revoke this invite?"
                    description="The link will stop working."
                    disabled={revoke.isPending}
                    onConfirm={() => revoke.mutate(invite.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  )
}

function FindCard() {
  const navigate = Route.useNavigate()
  const [text, setText] = useState("")
  const [scanning, setScanning] = useState(false)

  const open = (input: string) => {
    const code = Option.getOrNull(parseFriendCode(input))
    if (code !== null) navigate({ to: "/add/$code", params: { code } })
    return code !== null
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!open(text)) toast.error("That is not a friend code. Codes look like 7K2M-Q9XD.")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Find someone on Settle</CardTitle>
        <CardDescription>Use their friend code, or scan their QR code.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={submit} className="flex gap-2">
          <Input
            aria-label="Friend code"
            placeholder="7K2M-Q9XD"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit" disabled={text.trim() === ""}>
            Find
          </Button>
        </form>
        <Dialog open={scanning} onOpenChange={setScanning}>
          <DialogTrigger asChild>
            <Button variant="outline" className="self-start">
              <ScanLineIcon />
              Scan QR code
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Scan a friend's QR code</DialogTitle>
              <DialogDescription>They can find it under "Add friend".</DialogDescription>
            </DialogHeader>
            {/* Other QR codes are ignored, so the camera simply keeps looking. */}
            <QrScanner onScan={open} />
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}

function MyCodeCard() {
  const me = useMe()
  const code = formatFriendCode(me.friendCode)
  const replace = useMutation({
    mutationFn: () => Effect.runPromise(api.me.replaceFriendCode()),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your friend code</CardTitle>
        <CardDescription>
          Show this to someone who already uses Settle. You decide whether to accept them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-6">
        {/* Always dark on white: many scanners cannot read inverted codes. */}
        <div className="rounded-lg bg-white p-3">
          <QRCodeSVG
            value={`${window.location.origin}/add/${me.friendCode}`}
            size={160}
            title="Your friend code as a QR code"
          />
        </div>
        <div className="flex flex-col items-start gap-3">
          <code className="text-2xl tracking-wider">{code}</code>
          <div className="flex gap-2">
            <CopyButton text={code} label="Copy code" />
            <ConfirmButton
              label="Replace"
              title="Replace your friend code?"
              description="Your current code and QR code will stop working. Your friends stay your friends."
              disabled={replace.isPending}
              onConfirm={() => replace.mutate()}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
