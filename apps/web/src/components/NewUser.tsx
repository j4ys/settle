import { Link } from "@tanstack/react-router"
import { LinkIcon, UsersIcon } from "lucide-react"
import { EmptyState } from "@/components/Page"
import { Button } from "@/components/ui/button"

/** For someone without friends, who cannot do anything else yet. */
export function NewUser() {
  return (
    <EmptyState
      icon={<UsersIcon />}
      title="Add your first friend"
      actions={
        <>
          <Button asChild>
            <Link to="/add">
              <LinkIcon />
              Invite a friend
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/add" hash="friend-code">
              I have a friend code
            </Link>
          </Button>
        </>
      }
    >
      Settle works between friends. Send someone an invite link, or add a friend who already uses
      Settle with their code.
    </EmptyState>
  )
}
