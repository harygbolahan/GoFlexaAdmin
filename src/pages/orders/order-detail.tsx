import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  CheckCheck,
  Eye,
  KeyRound,
  QrCode,
  RefreshCw,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/ui/modal"
import { Textarea } from "@/components/ui/kit"
import { ReasonDialog } from "@/components/ui/reason-dialog"
import {
  DetailList,
  Mono,
  Notice,
  PageHeader,
  SectionCard,
  UserCell,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import { providerById } from "@/data/catalog"
import { humanize, shortId, tierLabel, verticalLabel } from "@/data/common"
import { walletBalance } from "@/data/finance"
import {
  orderByUuid,
  type Order,
  type OrderActor,
  type OrderEvent,
} from "@/data/orders"
import { NotFoundPage } from "@/pages/errors"
import { dateTime, fullDateTime, usd, usd4 } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const ACTOR_LABEL: Record<OrderActor, string> = {
  system: "System",
  user: "Customer",
  admin: "Admin",
  webhook: "Supplier webhook",
  cron: "Scheduler",
}

export function OrderDetailPage() {
  const { uuid } = useParams()
  const found = uuid ? orderByUuid(uuid) : undefined
  if (!found) return <NotFoundPage />
  return <OrderDetail key={found.uuid} initial={found} />
}

function OrderDetail({ initial }: { initial: Order }) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const run = useMockAction()
  const [order, setOrder] = React.useState(initial)
  const [dialog, setDialog] = React.useState<"refund" | "complete" | null>(null)
  usePageTitle(`Order ${shortId(order.uuid)}`)

  const provider = providerById(order.provider_id)
  const terminal = ["completed", "cancelled", "refunded", "failed"].includes(
    order.status
  )
  const canRefund =
    isAdmin && order.refunded === null && order.status !== "pending"
  const canComplete =
    isAdmin &&
    ["pending", "active", "needs_review", "failed"].includes(order.status)

  const addEvent = (
    to: Order["status"],
    note: string,
    patch: Partial<Order> = {}
  ) =>
    setOrder((o) => {
      const event: OrderEvent = {
        id: Math.max(0, ...o.events.map((e) => e.id)) + 1,
        from_status: o.status,
        to_status: to,
        actor: "admin",
        actor_id: 1,
        note,
        created_at: new Date().toISOString(),
      }
      return { ...o, ...patch, status: to, events: [...o.events, event] }
    })

  const recheck = async () => {
    await run({
      loading: "Asking the supplier…",
      success: "Supplier checked",
    })
    setOrder((o) => ({ ...o, check_attempts: o.check_attempts + 1 }))
  }

  const margin = order.total_price - order.cost_usd
  const marginPct = order.cost_usd > 0 ? (margin / order.cost_usd) * 100 : 0

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/orders", label: "Orders" }}
        title={`Order #${shortId(order.uuid)}`}
        meta={<StatusBadge status={order.status} />}
        description={`${verticalLabel(order.vertical)} · ${order.description} · placed ${dateTime(order.created_at)}`}
        actions={
          <>
            <Button variant="outline" disabled={terminal} onClick={recheck}>
              <RefreshCw /> Recheck with supplier
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant="outline"
                  disabled={!canComplete}
                  onClick={() => setDialog("complete")}
                >
                  <CheckCheck /> Mark complete
                </Button>
                <Button
                  variant="destructive"
                  disabled={!canRefund}
                  onClick={() => setDialog("refund")}
                >
                  <RotateCcw /> Refund
                </Button>
              </>
            )}
          </>
        }
      />

      {order.status === "failed" && order.failure_reason && (
        <Notice tone="danger" title="This order failed">
          {order.failure_reason}
        </Notice>
      )}
      {order.status === "needs_review" && (
        <Notice tone="warning" title="Needs a person to look at it">
          The supplier status is unknown after {order.check_attempts} checks.
          Confirm the result with the supplier, then mark the order complete or
          refund it.
        </Notice>
      )}
      {!isAdmin && (
        <Notice title="Assistant access">
          You can recheck orders with the supplier. Refunds and manual
          completion are limited to admins.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Summary">
            <DetailList
              items={[
                ["Status", <StatusBadge key="s" status={order.status} />],
                ["Service", verticalLabel(order.vertical)],
                ["Item", order.description],
                ["Quantity", order.quantity.toLocaleString("en-US")],
                ["Unit price", usd4(order.unit_price)],
                [
                  "Total charged",
                  <span key="t" className="font-semibold">
                    {usd(order.total_price)}
                  </span>,
                ],
                [
                  "Refunded",
                  order.refunded === null ? "No" : usd(order.refunded),
                ],
                ["Placed", fullDateTime(order.created_at)],
                [
                  "Completed",
                  order.completed_at ? fullDateTime(order.completed_at) : "—",
                ],
              ]}
            />
          </SectionCard>

          <SectionCard
            title={`${humanize(order.vertical)} details`}
            description="What the supplier returned for this order."
          >
            <DetailList
              items={Object.entries(order.details).map(([k, v]) => [
                humanize(k),
                typeof v === "boolean"
                  ? v
                    ? "Yes"
                    : "No"
                  : v === ""
                    ? "—"
                    : String(v),
              ])}
            />
          </SectionCard>

          {order.vertical === "logs" && (
            <CredentialsCard order={order} isAdmin={isAdmin} />
          )}
          {order.vertical === "esim" && (
            <EsimProfileCard order={order} isAdmin={isAdmin} />
          )}

          <SectionCard
            title="Timeline"
            description="Every status change, who made it and why."
          >
            <ol>
              {order.events.map((e, i) => (
                <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < order.events.length - 1 && (
                    <span className="absolute top-5 left-[7px] h-full w-px bg-border" />
                  )}
                  <span
                    className={cn(
                      "relative mt-1 size-4 shrink-0 rounded-full border-2 bg-card",
                      i === order.events.length - 1
                        ? "border-primary bg-primary"
                        : "border-input"
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusBadge status={e.to_status} />
                      <span className="text-xs text-muted-foreground">
                        {ACTOR_LABEL[e.actor]}
                        {" · "}
                        {dateTime(e.created_at)}
                      </span>
                    </div>
                    {e.note && <p className="mt-1 text-sm">{e.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Customer">
            <div className="space-y-3">
              <UserCell id={order.user_id} />
              <DetailList
                items={[
                  ["Tier at purchase", tierLabel(order.tier_at_purchase)],
                  ["Wallet balance", usd(walletBalance(order.user_id))],
                ]}
              />
              <Link
                to={`/users/${order.user_id}/orders`}
                className="inline-block text-[13px] font-medium text-primary hover:underline"
              >
                All orders from this customer
              </Link>
            </div>
          </SectionCard>

          <SectionCard
            title="Pricing and margin"
            description="Visible to staff only."
          >
            <DetailList
              items={[
                ["Charged", usd4(order.total_price)],
                ["Supplier cost", usd4(order.cost_usd)],
                [
                  "Margin",
                  <span
                    key="m"
                    className={cn(
                      "font-semibold",
                      margin < 0 ? "text-destructive" : "text-success"
                    )}
                  >
                    {usd4(margin)} ({marginPct.toFixed(1)}%)
                  </span>,
                ],
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Supplier"
            description="Real supplier names are never shown to customers."
          >
            <DetailList
              items={[
                ["Server shown", provider?.label ?? "—"],
                [
                  "Supplier",
                  provider ? (
                    <Link
                      key="p"
                      to="/providers"
                      className="font-medium text-primary hover:underline"
                    >
                      {provider.slug}
                    </Link>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Supplier reference",
                  order.provider_reference ? (
                    <Mono key="r" copy>
                      {order.provider_reference}
                    </Mono>
                  ) : (
                    "Not sent yet"
                  ),
                ],
                [
                  "Client reference",
                  <Mono key="c" copy>
                    {order.client_reference}
                  </Mono>,
                ],
                [
                  "Idempotency key",
                  <Mono key="i">{order.idempotency_key}</Mono>,
                ],
                ["Status checks", order.check_attempts],
                [
                  "Next check",
                  order.next_check_at ? dateTime(order.next_check_at) : "—",
                ],
              ]}
            />
          </SectionCard>

          <SectionCard title="Identifiers">
            <DetailList
              items={[
                [
                  "Order UUID",
                  <Mono key="u" copy>
                    {order.uuid}
                  </Mono>,
                ],
              ]}
            />
          </SectionCard>
        </div>
      </div>

      <ReasonDialog
        open={dialog === "refund"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Refund order #${shortId(order.uuid)}?`}
        description={`${usd(order.total_price)} goes back to the customer's wallet. This cannot be undone.`}
        confirmLabel="Refund order"
        tone="danger"
        onSubmit={async (reason) => {
          await run({
            loading: "Refunding…",
            success: `${usd(order.total_price)} refunded`,
          })
          addEvent("refunded", reason, {
            refunded: order.total_price,
            refunded_at: new Date().toISOString(),
          })
        }}
      />
      <ReasonDialog
        open={dialog === "complete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Mark order #${shortId(order.uuid)} complete?`}
        description="Use this when the supplier delivered but our status never updated. The customer is notified."
        confirmLabel="Mark complete"
        tone="success"
        onSubmit={async (reason) => {
          await run({
            loading: "Completing…",
            success: "Order marked complete",
          })
          addEvent("completed", reason, {
            completed_at: new Date().toISOString(),
          })
          toast.info(
            "Customer notified",
            "They received an order-completed message."
          )
        }}
      />
    </div>
  )
}

/* --------------------------- Sensitive deliverables ------------------------ */

function useRevealGuard() {
  const confirm = useConfirm()
  const toast = useToast()
  return async (what: string) => {
    const ok = await confirm({
      title: `Reveal ${what}?`,
      description: "This is recorded in the audit log with your name.",
      confirmLabel: "Reveal",
      tone: "warning",
    })
    if (ok)
      toast.info(
        "Access logged",
        `Revealing ${what} was added to the audit log.`
      )
    return ok
  }
}

function CredentialsCard({
  order,
  isAdmin,
}: {
  order: Order
  isAdmin: boolean
}) {
  const guard = useRevealGuard()
  const [shown, setShown] = React.useState(false)
  const delivered = order.details.delivered === true
  return (
    <SectionCard
      title="Delivered credentials"
      description="Stored encrypted. Only admins can reveal them."
      action={
        isAdmin && delivered && !shown ? (
          <Button
            variant="outline"
            size="sm"
            onClick={async () => setShown(await guard("account credentials"))}
          >
            <Eye /> Reveal
          </Button>
        ) : undefined
      }
    >
      {!delivered ? (
        <p className="text-sm text-muted-foreground">Nothing delivered yet.</p>
      ) : shown ? (
        <Textarea
          readOnly
          value={`login: demo.account+${shortId(order.uuid).toLowerCase()}@mail.com\npassword: Kx9#mQ2vLp\nrecovery: rec.${shortId(order.uuid).toLowerCase()}@mail.com`}
          className="font-mono text-[12px]"
        />
      ) : (
        <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">
          <KeyRound className="size-4" />
          {order.quantity} credential{order.quantity === 1 ? "" : "s"} · hidden
        </div>
      )}
    </SectionCard>
  )
}

function EsimProfileCard({
  order,
  isAdmin,
}: {
  order: Order
  isAdmin: boolean
}) {
  const guard = useRevealGuard()
  const [shown, setShown] = React.useState(false)
  return (
    <SectionCard
      title="eSIM profile"
      description="QR code and activation data."
      action={
        isAdmin && !shown ? (
          <Button
            variant="outline"
            size="sm"
            onClick={async () => setShown(await guard("the eSIM profile"))}
          >
            <Eye /> Reveal
          </Button>
        ) : undefined
      }
    >
      {shown ? (
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex size-28 items-center justify-center rounded-xl border bg-white text-black">
            <QrCode className="size-20" />
          </div>
          <DetailList
            className="min-w-56 flex-1"
            items={[
              ["SM-DP+ address", <Mono key="a">smdp.goflexa-demo.net</Mono>],
              [
                "Activation code",
                <Mono key="b" copy>{`GF-${shortId(order.uuid)}-ACT`}</Mono>,
              ],
              [
                "ICCID",
                <Mono key="c">{String(order.details.iccid ?? "—")}</Mono>,
              ],
            ]}
          />
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">
          <QrCode className="size-4" />
          Profile hidden
        </div>
      )}
    </SectionCard>
  )
}
