import { Link, type LinkProps } from "@tanstack/react-router"
import { ChevronLeftIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Logo } from "@/components/Logo"
import { Button } from "@/components/ui/button"

/**
 * A page below Friends or Groups. On a phone it has a small centred title with a
 * back button. On a larger screen the title is large, with a link back above it.
 */
export function Page({
  title,
  back,
  action,
  hideTitle = false,
  children,
}: {
  title: string
  back: { readonly label: string; readonly link: LinkProps }
  action?: ReactNode
  /** For pages that show their own heading. */
  hideTitle?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col md:pt-9 md:pb-12">
      <header className="-mx-5 grid grid-cols-[1fr_auto_1fr] items-center px-2 py-3 md:mx-0 md:flex md:flex-wrap md:justify-between md:gap-y-3 md:p-0 md:pb-6">
        <Link
          {...back.link}
          aria-label={`Back to ${back.label}`}
          className="flex size-11 items-center justify-center rounded-full hover:bg-muted md:-ml-2 md:size-auto md:h-11 md:gap-1 md:pr-3 md:text-sm md:text-muted-foreground"
        >
          <ChevronLeftIcon className="size-6 md:size-[18px]" />
          <span className="max-md:hidden">{back.label}</span>
        </Link>
        {hideTitle ? (
          <span className="md:hidden" />
        ) : (
          <h1 className="truncate text-center text-[17px] font-semibold md:order-last md:w-full md:text-left md:text-[32px] md:leading-tight md:tracking-[-0.02em]">
            {title}
          </h1>
        )}
        <div className="flex justify-end">{action}</div>
      </header>
      {children}
    </div>
  )
}

/** The main action. Stays in reach at the bottom of a phone. */
export function PageFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-auto flex flex-col gap-3 bg-background px-5 pt-4 pb-7 md:static md:mx-0 md:mt-6 md:px-0 md:pb-0">
      {children}
    </div>
  )
}

/** A picture, a title and a sentence in the middle, with the actions below. */
export function Message({
  picture,
  title,
  detail,
  children,
  actions,
}: {
  picture: ReactNode
  title: ReactNode
  /** Something small between the title and the text. */
  detail?: ReactNode
  children?: ReactNode
  actions?: ReactNode
}) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-3 py-10 text-center md:flex-none">
        <div className="mb-2">{picture}</div>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-balance [overflow-wrap:anywhere]">
          {title}
        </h1>
        {detail}
        {children !== undefined && (
          <div className="max-w-80 text-base leading-normal text-balance text-muted-foreground">
            {children}
          </div>
        )}
      </div>
      {actions !== undefined && (
        <div className="flex flex-col gap-2 md:mx-auto md:w-full md:max-w-96">{actions}</div>
      )}
    </>
  )
}

export function IconCircle({ children }: { children: ReactNode }) {
  return (
    <div className="flex size-24 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-9 [&_svg]:stroke-[1.75]">
      {children}
    </div>
  )
}

/** A page without the app around it. A card in the middle of a larger screen. */
export function StandalonePage({
  showLogo = true,
  children,
}: {
  showLogo?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-svh flex-col px-5 pb-9 md:pb-0">
      {showLogo && (
        <header className="px-1 pt-5 md:mx-auto md:w-full md:max-w-5xl">
          <Logo />
        </header>
      )}
      <main className="flex flex-1 flex-col md:m-auto md:w-full md:max-w-[440px] md:flex-none md:rounded-card md:bg-card md:p-9 md:pt-4 md:ring-1 md:ring-border">
        {children}
      </main>
    </div>
  )
}

/** For a list that is still empty, and other short explanations inside a page. */
export function EmptyState({
  icon,
  title,
  children,
  actions,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center px-4 pt-14 text-center">
      <div className="mb-5 flex size-18 items-center justify-center rounded-full bg-muted [&_svg]:size-7">
        {icon}
      </div>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-80 text-[15px] leading-normal text-muted-foreground">{children}</p>
      {actions !== undefined && (
        <div className="mt-6 flex w-full max-w-80 flex-col gap-2">{actions}</div>
      )}
    </div>
  )
}

export function BackHomeButton({ children = "Go to friends" }: { children?: ReactNode }) {
  return (
    <Button asChild size="lg">
      <Link to="/">{children}</Link>
    </Button>
  )
}
