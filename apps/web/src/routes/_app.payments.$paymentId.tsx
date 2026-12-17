import { type Settlement, SettlementId } from "@settle/domain"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Effect } from "effect"
import { Undo2Icon } from "lucide-react"
import { toast } from "sonner"
import { Card, SectionTitle } from "@/components/Card"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { Page } from "@/components/Page"
import { FromTo, PaymentParts } from "@/components/PaymentParts"
import { NotFound } from "@/components/StatusPages"
import { Button } from "@/components/ui/button"
import { api, idFrom, settlementQuery, useMe } from "@/lib/api"
import { formatDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { firstName } from "@/lib/people"

export const Route = createFileRoute("/_app/payments/$paymentId")({
  loader: async ({ context, params }) => {
    const paymentId = idFrom(SettlementId, params.paymentId)
    await context.queryClient.ensureQueryData(settlementQuery(paymentId))
    return { paymentId }
  },
  component: PaymentPage,
})

function PaymentPage() {
  const { paymentId } = Route.useLoaderData()
  const { data } = useSuspenseQuery(settlementQuery(paymentId))
  return data === null ? <NotFound /> : <PaymentDetail payment={data} />
}

function PaymentDetail({ payment }: { payment: Settlement }) {
  const me = useMe()
  const navigate = Route.useNavigate()
  const { from, to, currency, parts } = payment
  const iPaid = from.id === me.id
  const other = iPaid ? to : from
  const name = firstName(other.name)
  const amount = formatMoney(payment.amount, currency)
  const otherPage = { to: "/people/$userId", params: { userId: other.id } } as const

  const undo = useMutation({
    mutationFn: () => Effect.runPromise(api.settlements.undo({ params: { id: payment.id } })),
    onSuccess: async () => {
      await navigate({ ...otherPage, replace: true })
      toast.success("Payment undone")
    },
  })

  const named = parts.map((part) => ({
    name: part.group?.name ?? "One-to-one",
    amount: part.amount,
  }))

  return (
    <Page title="Payment" back={{ label: other.name, link: otherPage }}>
      <div className="flex flex-col gap-5 pb-9">
        <Card className="flex flex-col items-center gap-2 px-5 py-6 text-center">
          <FromTo from={from} to={to} />
          <p className="mt-2 text-[17px] font-medium">
            {iPaid ? `You paid ${name}` : `${name} paid you`}
          </p>
          <p className="text-[40px] leading-tight font-semibold tracking-[-0.03em] tabular-nums">
            {amount}
          </p>
          <p className="text-sm text-muted-foreground">{formatDate(payment.paidOn)}</p>
        </Card>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Covers</SectionTitle>
          <Card className="p-[18px]">
            {named.length === 1 ? (
              <p className="text-[15px] font-medium">{named[0]?.name}</p>
            ) : (
              <PaymentParts
                parts={named}
                currency={currency}
                payer={iPaid ? "You" : name}
                receiver={iPaid ? name : "You"}
                total={payment.amount}
              />
            )}
          </Card>
        </section>

        <p className="text-center text-[13px] text-muted-foreground">
          Recorded by {payment.createdBy === me.id ? "you" : name}
        </p>
        <ConfirmDialog
          trigger={
            <Button variant="destructive-outline" pending={undo.isPending}>
              {!undo.isPending && <Undo2Icon />}
              Undo payment
            </Button>
          }
          title={`Undo this ${amount} payment?`}
          action={{ label: "Undo payment", onSelect: () => undo.mutate() }}
        >
          The balance will go back to what it was.
        </ConfirmDialog>
      </div>
    </Page>
  )
}
