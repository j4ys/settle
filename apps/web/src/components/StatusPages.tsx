import { useRouter } from "@tanstack/react-router"
import { CloudAlertIcon, LogInIcon, SearchXIcon } from "lucide-react"
import { BackHomeButton, IconCircle, Message, StandalonePage } from "@/components/Page"
import { Button } from "@/components/ui/button"
import { errorMessage, tagOf } from "@/lib/api"

/** Inside the app, next to the navigation. */
export function NotFound() {
  return (
    <div className="flex flex-1 flex-col pb-9">
      <NotFoundMessage />
    </div>
  )
}

/** Also shown when you have no access, so nobody learns that the page exists. */
export function NotFoundMessage() {
  return (
    <Message
      picture={
        <IconCircle>
          <SearchXIcon />
        </IconCircle>
      }
      title="Page not found"
      actions={<BackHomeButton>Go home</BackHomeButton>}
    >
      It may have been deleted, or you may not have access to it.
    </Message>
  )
}

/** For pages that do not have the app around them. */
export function StandaloneErrorPage({ error }: { error: unknown }) {
  return (
    <StandalonePage>
      <ErrorMessage error={error} />
    </StandalonePage>
  )
}

export function ErrorPage({ error }: { error: unknown }) {
  return (
    <div className="flex flex-1 flex-col pb-9">
      <ErrorMessage error={error} />
    </div>
  )
}

function ErrorMessage({ error }: { error: unknown }) {
  const router = useRouter()
  if (tagOf(error) === "Unauthorized") {
    const here = window.location.pathname + window.location.search
    return (
      <Message
        picture={
          <IconCircle>
            <LogInIcon />
          </IconCircle>
        }
        title="Please sign in again"
        actions={
          // A full load, so nothing about the old session stays in memory.
          <Button
            size="lg"
            onClick={() => window.location.assign(`/login?redirect=${encodeURIComponent(here)}`)}
          >
            Sign in
          </Button>
        }
      >
        Your session has ended.
      </Message>
    )
  }
  return (
    <Message
      picture={
        <IconCircle>
          <CloudAlertIcon />
        </IconCircle>
      }
      title="Something went wrong"
      actions={
        <Button size="lg" onClick={() => router.invalidate()}>
          Try again
        </Button>
      }
    >
      {errorMessage(error)}
    </Message>
  )
}
