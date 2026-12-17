import { cn } from "cn"
import { Card } from "@/components/Card"

function Bar({ className }: { className?: string }) {
  return <span className={cn("block h-3 rounded-full bg-muted", className)} />
}

/** Rows with a picture, a name and a balance. */
export function SkeletonRows({ count = 5 }: { count?: number }) {
  return (
    <Card className="animate-pulse divide-y px-4 py-1">
      {Array.from({ length: count }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows are all the same
        <div key={index} className="flex min-h-16 items-center gap-3">
          <span className="size-10 rounded-full bg-muted" />
          <Bar className="w-36" />
          <Bar className="ml-auto w-18" />
        </div>
      ))}
    </Card>
  )
}

/** Shown while any page inside the app loads. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-6 py-6 md:py-10">
      <Bar className="h-7 w-36" />
      <Card className="flex animate-pulse gap-16 p-5">
        {["w-16", "w-20"].map((width) => (
          <div key={width} className="flex flex-col gap-3">
            <Bar className={width} />
            <Bar className="h-5 w-28" />
          </div>
        ))}
      </Card>
      <SkeletonRows />
    </div>
  )
}
