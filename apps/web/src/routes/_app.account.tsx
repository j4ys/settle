import { formatFriendCode, type Me } from "@settle/domain"
import { useMutation } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Effect } from "effect"
import {
  ChevronRightIcon,
  LinkIcon,
  LogOutIcon,
  Maximize2Icon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { useState } from "react"
import { toast } from "sonner"
import { Card } from "@/components/Card"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { CopyButton } from "@/components/CopyButton"
import { Page } from "@/components/Page"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import { FullScreen, FullScreenClose } from "@/components/ui/sheet"
import { api, useMe } from "@/lib/api"
import { authClient } from "@/lib/auth"

export const Route = createFileRoute("/_app/account")({ component: AccountPage })

function AccountPage() {
  const me = useMe()
  return (
    <Page title="Account" back={{ label: "Friends", link: { to: "/" } }}>
      <div className="flex flex-col gap-3.5 pb-4 md:gap-6">
        <div className="flex flex-col items-center gap-1.5 text-center md:flex-row md:gap-4 md:text-left">
          <UserAvatar person={me} size={64} />
          <div className="[overflow-wrap:anywhere]">
            <p className="text-[19px] leading-snug font-semibold">{me.name}</p>
            <p className="text-sm text-muted-foreground">{me.email}</p>
          </div>
        </div>
        <FriendCodeCard me={me} />
        <Link
          to="/add"
          className="flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm leading-snug hover:bg-muted"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <LinkIcon className="size-[18px]" />
          </span>
          <span className="flex-1">
            <b className="font-semibold">Friend not on Settle?</b> Send an invite link.
          </span>
          <ChevronRightIcon className="size-[18px] shrink-0 text-subtle-foreground" />
        </Link>
      </div>
      <SignOut />
    </Page>
  )
}

/** Always dark on white: many scanners cannot read inverted codes. */
function FriendQrCode({ me, className }: { me: Me; className: string }) {
  return (
    <QRCodeSVG
      value={`${window.location.origin}/add/${me.friendCode}`}
      bgColor="#ffffff"
      fgColor="#111111"
      title="Your friend code as a QR code"
      className={className}
    />
  )
}

function FriendCodeCard({ me }: { me: Me }) {
  const [enlarged, setEnlarged] = useState(false)
  const code = formatFriendCode(me.friendCode)
  const replace = useMutation({
    mutationFn: () => Effect.runPromise(api.me.replaceFriendCode()),
    onSuccess: () => toast.success("Your friend code was replaced"),
  })

  return (
    <Card className="flex flex-col items-center gap-3 p-[18px] text-center md:flex-row md:gap-7 md:p-6 md:text-left">
      <button
        type="button"
        aria-label="Show QR code larger"
        onClick={() => setEnlarged(true)}
        className="relative rounded-2xl bg-white p-4 ring-1 ring-border outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring"
      >
        <FriendQrCode me={me} className="size-50" />
        <span className="absolute -top-2.5 -right-2.5 flex size-8 items-center justify-center rounded-full bg-white text-[#18181b] shadow-md ring-1 ring-[#d4d4d8]">
          <Maximize2Icon className="size-[15px]" />
        </span>
      </button>
      <div className="flex w-full flex-col gap-3">
        <div>
          <h2 className="text-[13px] font-medium text-muted-foreground">Your friend code</h2>
          <p className="mt-1 pl-[0.14em] font-mono text-[28px] font-medium tracking-[0.14em] md:pl-0">
            {code}
          </p>
        </div>
        <p className="text-sm leading-normal text-muted-foreground">
          Show this to someone who already uses Settle. You decide whether to accept them.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton text={code} copied="Code copied" variant="outline" size="sm">
            Copy code
          </CopyButton>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm" pending={replace.isPending}>
                {!replace.isPending && <RefreshCwIcon />}
                Replace code
              </Button>
            }
            title="Replace your friend code?"
            action={{ label: "Replace code", onSelect: () => replace.mutate() }}
            destructive={false}
          >
            Your current code and QR code will stop working. Your friends stay your friends.
          </ConfirmDialog>
        </div>
      </div>

      <FullScreen
        open={enlarged}
        onOpenChange={setEnlarged}
        title="Your QR code"
        className="bg-white text-[#18181b] dark:bg-white"
      >
        <FullScreenClose asChild>
          <button
            type="button"
            aria-label="Close"
            className="m-3 flex size-11 items-center justify-center self-end rounded-full hover:bg-black/5"
          >
            <XIcon className="size-6" />
          </button>
        </FullScreenClose>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 pb-20 text-center">
          <p className="text-[22px] font-semibold [overflow-wrap:anywhere]">{me.name}</p>
          <FriendQrCode me={me} className="size-auto w-full max-w-96" />
          <p className="pl-[0.14em] font-mono text-[34px] font-medium tracking-[0.14em]">{code}</p>
          <p className="text-sm text-[#52525b]">Scan with Settle or your phone’s camera</p>
        </div>
      </FullScreen>
    </Card>
  )
}

function SignOut() {
  const [pending, setPending] = useState(false)
  const signOut = async () => {
    setPending(true)
    const { error } = await authClient.signOut()
    if (error) {
      toast.error("Could not sign out. Please try again.")
      setPending(false)
      return
    }
    // A full load drops everything held in memory about this user.
    window.location.assign("/login")
  }
  return (
    <div className="sticky bottom-0 -mx-5 mt-auto border-t bg-background px-5 pt-2.5 pb-6 md:static md:mx-0 md:mt-0 md:px-0 md:pt-6">
      <Button variant="outline" className="w-full md:w-auto" pending={pending} onClick={signOut}>
        {!pending && <LogOutIcon />}
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  )
}
