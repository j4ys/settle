import { GroupId, type GroupRecap } from "@settle/domain"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { ListSection } from "@/components/Card"
import { Page } from "@/components/Page"
import { RecapCard, timesText } from "@/components/RecapCard"
import { NotFound } from "@/components/StatusPages"
import { UserAvatar } from "@/components/UserAvatar"
import { groupRecapQuery, idFrom, useMe } from "@/lib/api"

export const Route = createFileRoute("/_app/groups/$groupId/recap")({
  loader: async ({ context, params }) => {
    const groupId = idFrom(GroupId, params.groupId)
    await context.queryClient.ensureQueryData(groupRecapQuery(groupId))
    return { groupId }
  },
  component: RecapPage,
})

function RecapPage() {
  const { groupId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(groupRecapQuery(groupId))
  return data === null ? <NotFound /> : <Recap recap={data} />
}

function Recap({ recap }: { recap: GroupRecap }) {
  const me = useMe()
  const { group, people, payers } = recap
  return (
    <Page
      title="Recap"
      back={{
        label: group.name,
        link: { to: "/groups/$groupId", params: { groupId: group.id } },
      }}
    >
      <div className="flex flex-col gap-6 pb-9">
        <RecapCard
          recap={recap}
          title={
            <h2 className="text-[22px] leading-tight font-semibold [overflow-wrap:anywhere]">
              {group.name}
            </h2>
          }
        />
        <ListSection title="Who paid how often">
          {payers.map(({ userId, times }) => {
            const person = people.find(({ id }) => id === userId)
            return (
              person && (
                <li key={userId} className="flex min-h-15 items-center gap-3 py-2">
                  <UserAvatar person={person} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                    {userId === me.id ? "You" : person.name}
                  </span>
                  <span className="text-[15px] tabular-nums">{timesText(times)}</span>
                </li>
              )
            )
          })}
        </ListSection>
      </div>
    </Page>
  )
}
