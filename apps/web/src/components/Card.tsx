import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"

/** In the dark theme the lighter background is enough, so there is no outline. */
export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-card bg-card ring-1 ring-border dark:ring-transparent", className)}
      {...props}
    />
  )
}

/** A heading with a card of rows below it. Give each child a `key`. */
export function ListSection({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      {title !== undefined && <SectionTitle>{title}</SectionTitle>}
      <Card>
        <ul className="divide-y px-4 py-1">{children}</ul>
      </Card>
    </section>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-[13px] font-medium text-muted-foreground">{children}</h2>
}

export function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-notice-surface px-3 py-2.5 text-[13px] leading-normal text-notice ring-1 ring-notice-border [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      <span>{children}</span>
    </p>
  )
}
