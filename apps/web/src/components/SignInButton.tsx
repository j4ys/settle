import type { InviteToken } from "@settle/domain"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth"

export function SignInButton({
  returnTo,
  inviteToken,
}: {
  returnTo: string
  /** Lets a new person sign up. Existing users do not need one. */
  inviteToken?: InviteToken
}) {
  const [pending, setPending] = useState(false)

  const signIn = async () => {
    setPending(true)
    // On success the browser leaves for Google, so `pending` stays on.
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: returnTo,
      errorCallbackURL: "/login",
      // The server's sign-up check reads this. See `auth/Auth.ts`.
      additionalData: { inviteToken },
    })
    if (error) {
      toast.error("Could not reach Google. Please try again.")
      setPending(false)
    }
  }

  return (
    <Button size="lg" onClick={signIn} pending={pending}>
      {pending ? "Opening Google…" : "Continue with Google"}
    </Button>
  )
}
