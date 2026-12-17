import { type Invite, type InviteId, parseFriendCode } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useLocation } from "@tanstack/react-router"
import { DateTime, Effect, Option } from "effect"
import {
  CircleAlertIcon,
  ClockIcon,
  InfoIcon,
  LinkIcon,
  QrCodeIcon,
  ScanLineIcon,
  UserCheckIcon,
} from "lucide-react"
import { type FormEvent, type ReactNode, useState } from "react"
import { Card, ListSection, Notice } from "@/components/Card"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { CopyButton } from "@/components/CopyButton"
import { Page } from "@/components/Page"
import { QrScanner } from "@/components/QrScanner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, invitesQuery } from "@/lib/api"
import { formatDate, today } from "@/lib/dates"

export const Route = createFileRoute("/_app/add/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(invitesQuery),
  component: AddFriendPage,
})

function AddFriendPage() {
  const { data: invites } = useSuspenseQuery(invitesQuery)
  return (
    <Page title="Add friend" back={{ label: "Friends", link: { to: "/friends" } }}>
      <div className="grid items-start gap-4 pb-6 md:grid-cols-2">
        <InviteCard invites={invites} />
        {invites.length > 0 && (
          <div className="md:order-last md:col-span-2">
            <OpenInvites invites={invites} />
          </div>
        )}
        <FindCard />
      </div>
      <Link
        to="/account"
        className="mb-6 flex min-h-11 items-center gap-2 self-center text-sm font-medium underline underline-offset-2"
      >
        <QrCodeIcon className="size-[18px]" />
        Show my code
      </Link>
    </Page>
  )
}

function CardHeading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-semibold tracking-[0.08em] text-subtle-foreground uppercase">
        {label}
      </p>
      <h2 className="mt-1.5 text-lg font-semibold">{children}</h2>
    </div>
  )
}

function InviteCard({ invites }: { invites: ReadonlyArray<Invite> }) {
  const create = useMutation({
    mutationFn: () => Effect.runPromise(api.invites.create()),
  })
  // Stop showing the new link once it has been used or revoked.
  const created = invites.some((invite) => invite.id === create.data?.invite.id)
    ? create.data
    : undefined
  const link = created && `${window.location.origin}/invite/${created.token}`

  return (
    <Card className="flex flex-col gap-3 p-[18px]">
      <CardHeading label="New to Settle">Invite someone new</CardHeading>
      <p className="text-sm leading-normal text-muted-foreground">
        They need a link to join Settle. Each link works for one person and lasts 7 days.
      </p>
      {link !== undefined && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="invite-link">Your invite link</Label>
          <div className="flex gap-2">
            <Input
              id="invite-link"
              readOnly
              value={link}
              onFocus={(event) => event.target.select()}
              className="h-12 flex-1 bg-muted px-3 font-mono text-[13px] text-ellipsis"
            />
            <CopyButton text={link} copied="Link copied" className="px-4 text-sm">
              Copy
            </CopyButton>
          </div>
          <Notice icon={<InfoIcon />}>Copy this link now. It will not be shown again.</Notice>
        </div>
      )}
      <Button
        variant={link === undefined ? "default" : "outline"}
        pending={create.isPending}
        onClick={() => create.mutate()}
      >
        {!create.isPending && <LinkIcon />}
        {link === undefined ? "Create invite link" : "Create another link"}
      </Button>
    </Card>
  )
}

function OpenInvites({ invites }: { invites: ReadonlyArray<Invite> }) {
  const revoke = useMutation({
    mutationFn: (id: InviteId) => Effect.runPromise(api.invites.revoke({ params: { id } })),
  })
  return (
    <ListSection title="Open invites">
      {invites.map((invite) => (
        <li key={invite.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">
              Expires {formatDate(today(DateTime.toDate(invite.expiresAt)))}
            </p>
            <p className="mt-1 flex gap-1.5 text-[13px] text-subtle-foreground [&_svg]:mt-[3px] [&_svg]:size-3.5 [&_svg]:shrink-0">
              {invite.claimed ? <UserCheckIcon /> : <ClockIcon />}
              {invite.claimed
                ? "Someone signed up with it, but has not accepted yet"
                : "Not used yet"}
            </p>
          </div>
          <ConfirmDialog
            trigger={
              <Button
                variant="destructive-ghost"
                size="sm"
                className="-mr-1 px-3"
                pending={revoke.isPending && revoke.variables === invite.id}
              >
                Revoke
              </Button>
            }
            title="Revoke this invite?"
            action={{ label: "Revoke invite", onSelect: () => revoke.mutate(invite.id) }}
          >
            The link will stop working.
          </ConfirmDialog>
        </li>
      ))}
    </ListSection>
  )
}

function FindCard() {
  const navigate = Route.useNavigate()
  const wantsToType = useLocation({ select: (location) => location.hash === "friend-code" })
  const [text, setText] = useState("")
  const [invalid, setInvalid] = useState(false)
  const [scanning, setScanning] = useState(false)

  const open = (input: string) => {
    const code = Option.getOrNull(parseFriendCode(input))
    if (code !== null) navigate({ to: "/add/$code", params: { code } })
    return code !== null
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setInvalid(!open(text))
  }

  return (
    <Card className="flex flex-col gap-3 p-[18px]">
      <CardHeading label="Already on Settle">Find someone on Settle</CardHeading>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <Label htmlFor="friend-code">Friend code</Label>
        <div className="flex gap-2">
          <Input
            id="friend-code"
            placeholder="7K2M-Q9XD"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus={wantsToType}
            className="h-12 flex-1 px-3.5 font-mono text-[17px] tracking-widest"
            value={text}
            aria-invalid={invalid}
            aria-describedby={invalid ? "friend-code-problem" : undefined}
            onChange={(event) => {
              setText(event.target.value)
              setInvalid(false)
            }}
          />
          <Button type="submit" variant="outline">
            Find
          </Button>
        </div>
        {invalid && (
          <p
            id="friend-code-problem"
            role="alert"
            className="flex gap-1.5 text-[13px] leading-normal text-destructive"
          >
            <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
            That is not a friend code. Codes look like 7K2M-Q9XD.
          </p>
        )}
      </form>
      <Button variant="outline" onClick={() => setScanning(true)}>
        <ScanLineIcon />
        Scan QR code
      </Button>
      {/* Other QR codes are ignored, so the camera simply keeps looking. */}
      <QrScanner open={scanning} onOpenChange={setScanning} onScan={open} />
    </Card>
  )
}
