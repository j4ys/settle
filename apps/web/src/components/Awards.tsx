import type { Award, Dashboard } from "@settle/domain"
import { CrownIcon, ZapIcon } from "lucide-react"
import { Card, SectionTitle } from "@/components/Card"
import { UserAvatar } from "@/components/UserAvatar"
import { useMe } from "@/lib/api"
import { formatMonthName } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

const describe = (award: Award) =>
  award.type === "biggestSpender"
    ? {
        title: "Biggest spender",
        detail: `Paid ${formatMoney(award.amount, award.currency)}`,
        icon: <CrownIcon />,
        color: "bg-[#ffd23f]",
      }
    : {
        title: "Fastest to settle",
        detail:
          award.days === 0
            ? "On the same day"
            : `After ${award.days} ${award.days === 1 ? "day" : "days"}`,
        icon: <ZapIcon />,
        color: "bg-[#64dfdf]",
      }

export function Awards({
  awards: { month, list },
  today,
}: {
  awards: NonNullable<Dashboard["awards"]>
  today: string
}) {
  const me = useMe()
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle>
        {formatMonthName(`${month}-01`)} awards{today.startsWith(month) && " so far"}
      </SectionTitle>
      <ul className="grid auto-cols-fr grid-flow-col gap-3">
        {list.map((award) => {
          const { title, detail, icon, color } = describe(award)
          return (
            <li key={award.type}>
              <Card className="flex h-full flex-col items-center px-2.5 py-[18px] text-center">
                <span className="relative">
                  <UserAvatar person={award.person} size={72} mood="happy" />
                  <span
                    aria-hidden
                    className={`absolute -right-1.5 -bottom-1 flex size-8 items-center justify-center rounded-full text-[#1d1b2e] ring-3 ring-card [&_svg]:size-4 [&_svg]:stroke-[2.5] ${color}`}
                  >
                    {icon}
                  </span>
                </span>
                <span className="mt-3 text-[13px] text-muted-foreground">{title}</span>
                <span className="max-w-full truncate text-[17px] font-semibold">
                  {award.person.id === me.id ? "You" : firstName(award.person.name)}
                </span>
                <span className="text-[13px] text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                  {detail}
                </span>
              </Card>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
