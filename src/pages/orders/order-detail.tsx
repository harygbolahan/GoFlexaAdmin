import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  CheckCheck,
  Loader2,
  RefreshCw,
  RotateCcw,
  SearchCheck,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { ApproxLocal } from "@/components/approx-local"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/kit"
import { ReasonDialog } from "@/components/ui/reason-dialog"
import {
  Avatar,
  DetailList,
  JsonBlock,
  Mono,
  Notice,
  PageHeader,
  SectionCard,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { humanize, verticalLabel } from "@/data/common"
import { levelName, useLevels } from "@/lib/api/config"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  amount,
  completeOrder,
  getOrder,
  lookupAtSupplier,
  orderActions,
  orderNumber,
  recheckOrder,
  refundOrder,
  type AdminOrderDetail,
  type OrderActor,
  type OrderEvent,
  type OrderSupplierCall,
} from "@/lib/api/orders"
import { getUser } from "@/lib/api/users"
import { NotFoundPage } from "@/pages/errors"
import {
  useCompletionFields,
  VerticalDetails,
} from "@/pages/orders/order-vertical"
import { dateTime, fullDateTime, money, num, usd4 } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

/** While the outcome is open, keep the page current. */
const POLL_MS = 15_000

const ACTOR_LABEL: Record<OrderActor, string> = {
  system: "System",
  user: "Customer",
  admin: "Staff",
  webhook: "Supplier webhook",
  cron: "Scheduler",
}

const fmt = (m: { amount: string; currency: string }) =>
  money(Number(m.amount), m.currency)

const isOpen = (status: string) =>
  ["pending", "active", "needs_review"].includes(status)

export function OrderDetailPage() {
  const { uuid = "" } = useParams()
  const [order, setOrder] = React.useState<AdminOrderDetail | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getOrder(uuid, ctrl.signal)
      .then((o) => {
        setOrder(o)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [uuid, version])

  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  const open = order?.uuid === uuid && isOpen(order.status)
  React.useEffect(() => {
    if (!open) return
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [open, reload])

  if (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 422)
  )
    return <NotFoundPage />
  if (!order || order.uuid !== uuid) {
    return error ? (
      <Notice tone="danger" title="Couldn't load this order">
        {errorMessage(error)}{" "}
        <button
          type="button"
          onClick={reload}
          className="font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </Notice>
    ) : (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }

  return <OrderDetail order={order} onChange={setOrder} reload={reload} />
}

function OrderDetail({
  order,
  onChange,
  reload,
}: {
  order: AdminOrderDetail
  onChange: (o: AdminOrderDetail) => void
  reload: () => void
}) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [dialog, setDialog] = React.useState<"refund" | "complete" | null>(null)
  const [rechecking, setRechecking] = React.useState(false)
  const [looking, setLooking] = React.useState(false)
  const number = orderNumber(order.uuid)
  usePageTitle(`Order #${number}`)

  const blocked = orderActions(order, isAdmin)
  const remaining = amount(order.total_price) - amount(order.refunded)

  const recheck = async () => {
    setRechecking(true)
    try {
      onChange(await recheckOrder(order.uuid))
      toast.success(
        "Check queued",
        "The supplier is being asked now. This page updates when it answers."
      )
      // The job usually lands within seconds; look again shortly.
      window.setTimeout(reload, 4000)
    } catch (err) {
      toast.error("Couldn't recheck", errorMessage(err))
    } finally {
      setRechecking(false)
    }
  }

  const lookup = async () => {
    setLooking(true)
    try {
      const { data, meta } = await lookupAtSupplier(order.uuid)
      onChange(data)
      const found = meta.lookup
      toast.success(
        "Supplier answered",
        found
          ? `${humanize(found.outcome)} · ${found.delivered} of ${found.expected} accounts delivered. The call is in the timeline.`
          : "The call is in the timeline."
      )
    } catch (err) {
      toast.error("Couldn't look it up", errorMessage(err))
    } finally {
      setLooking(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/orders", label: "Orders" }}
        title={`Order #${number}`}
        meta={<StatusBadge status={order.status} />}
        description={`${verticalLabel(order.vertical)} · ${order.description} · placed ${dateTime(order.created_at)}`}
        actions={
          <>
            <ActionButton
              blockedBy={blocked.recheck}
              onClick={recheck}
              busy={rechecking}
              icon={RefreshCw}
            >
              Recheck with supplier
            </ActionButton>
            {isAdmin &&
              order.vertical === "logs" &&
              order.provider_reference && (
                <ActionButton
                  blockedBy={null}
                  onClick={lookup}
                  busy={looking}
                  icon={SearchCheck}
                >
                  Look up at supplier
                </ActionButton>
              )}
            {isAdmin && (
              <>
                <ActionButton
                  blockedBy={blocked.complete}
                  onClick={() => setDialog("complete")}
                  icon={CheckCheck}
                >
                  Mark complete
                </ActionButton>
                <ActionButton
                  blockedBy={blocked.refund}
                  onClick={() => setDialog("refund")}
                  icon={RotateCcw}
                  destructive
                >
                  Refund
                </ActionButton>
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
          The supplier's answer is unknown after {num(order.check_attempts)}{" "}
          check{order.check_attempts === 1 ? "" : "s"}
          {order.failure_reason ? ` (${order.failure_reason})` : ""}. Confirm
          the result with the supplier, then{" "}
          {isAdmin
            ? "mark the order complete or refund it."
            : "ask an admin to complete or refund it."}
        </Notice>
      )}
      {!order.provider.is_enabled && isOpen(order.status) && (
        <Notice tone="warning" title="This supplier is switched off">
          Rechecks still work, but no new orders go to{" "}
          {isAdmin ? order.provider.slug : order.server}.
        </Notice>
      )}
      {!isAdmin && (
        <Notice title="Assistant access">
          You can recheck orders with the supplier. Refunds, manual completion,
          credentials, eSIM profiles and margins are limited to admins.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <SectionCard title="Summary">
            <DetailList
              items={[
                ["Status", <StatusBadge key="s" status={order.status} />],
                ["Service", verticalLabel(order.vertical)],
                ["Item", order.description],
                ["Quantity", num(order.quantity)],
                ["Unit price", fmt(order.unit_price)],
                [
                  "Total charged",
                  <span key="t" className="font-semibold">
                    {fmt(order.total_price)}
                    {order.total_price.currency === "USD" && (
                      <ApproxLocal
                        usd={amount(order.total_price)}
                        className="ml-2 text-xs font-normal text-muted-foreground"
                      />
                    )}
                  </span>,
                ],
                [
                  "Refunded",
                  order.refunded
                    ? `${fmt(order.refunded)}${remaining > 0 ? " (partial)" : ""}`
                    : "No",
                ],
                ["Placed", fullDateTime(order.created_at)],
                ...optionalDates(order),
              ]}
            />
          </SectionCard>

          <VerticalDetails order={order} isAdmin={isAdmin} />

          <Timeline events={order.events} calls={order.supplier_calls} />
        </div>

        <div className="min-w-0 space-y-4">
          <CustomerCard order={order} />
          {order.can_see_money && <PricingCard order={order} />}
          <SupplierCard order={order} isAdmin={isAdmin} />
          <SectionCard title="Identifiers">
            <DetailList
              items={[
                [
                  "Order number",
                  <Mono key="n" copy>
                    {number}
                  </Mono>,
                ],
                [
                  "Order UUID",
                  <Mono key="u" copy>
                    {order.uuid}
                  </Mono>,
                ],
                [
                  "Purchase entry",
                  order.purchase_reference ? (
                    <Mono key="p">{order.purchase_reference}</Mono>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Refund entry",
                  order.refund_entry_id ? `#${order.refund_entry_id}` : "—",
                ],
                [
                  "Last updated",
                  order.updated_at ? dateTime(order.updated_at) : "—",
                ],
              ]}
            />
          </SectionCard>
          {order.input && Object.keys(order.input).length > 0 && (
            <SectionCard
              title="Order input"
              description="What the customer asked for, as stored."
            >
              <JsonBlock value={order.input} />
            </SectionCard>
          )}
        </div>
      </div>

      <ReasonDialog
        open={dialog === "refund"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Refund order #${number}?`}
        description={
          <>
            {money(remaining, order.total_price.currency)} goes back to the
            customer's wallet.
            {order.status === "active" &&
              " The order is cancelled first, with your reason standing in for the supplier's confirmation."}{" "}
            This can't be undone.
          </>
        }
        confirmLabel="Refund order"
        tone="danger"
        onSubmit={async (reason) => {
          try {
            const next = await refundOrder(order.uuid, reason)
            onChange(next)
            toast.success(
              "Order refunded",
              next.refunded
                ? `${fmt(next.refunded)} back in the wallet.`
                : undefined
            )
          } catch (err) {
            toast.error("Couldn't refund", errorMessage(err))
            throw err
          }
        }}
      />
      <CompleteDialog
        order={order}
        open={dialog === "complete"}
        onOpenChange={(o) => !o && setDialog(null)}
        onDone={onChange}
      />
    </div>
  )
}

/** A header action that stays visible when not allowed, with the reason on hover. */
function ActionButton({
  blockedBy,
  onClick,
  busy = false,
  icon: Icon,
  destructive = false,
  children,
}: {
  blockedBy: string | null
  onClick: () => void
  busy?: boolean
  icon: React.ElementType
  destructive?: boolean
  children: React.ReactNode
}) {
  const button = (
    <Button
      variant={destructive ? "destructive" : "outline"}
      disabled={blockedBy !== null || busy}
      onClick={onClick}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Icon />}
      {children}
    </Button>
  )
  // Disabled buttons don't fire pointer events, so the title sits on a wrapper.
  return blockedBy ? (
    <span title={blockedBy} className="cursor-not-allowed">
      {button}
      <span className="sr-only">{blockedBy}</span>
    </span>
  ) : (
    button
  )
}

function optionalDates(o: AdminOrderDetail): [string, React.ReactNode][] {
  const rows: [string, string | null][] = [
    ["Completed", o.completed_at],
    ["Cancelled", o.cancelled_at],
    ["Refunded at", o.refunded_at],
    ["Expires", o.expires_at],
    ["Refundable until", o.refundable_until],
  ]
  return rows
    .filter(([, v]) => v)
    .map(([label, v]) => [label, fullDateTime(v as string)])
}

/* ------------------------------- Side cards -------------------------------- */

function CustomerCard({ order }: { order: AdminOrderDetail }) {
  const levels = useLevels()
  const [balance, setBalance] = React.useState<string | null>(null)
  const u = order.user

  React.useEffect(() => {
    const ctrl = new AbortController()
    getUser(order.user_id, ctrl.signal)
      .then((user) =>
        setBalance(user.wallet_balance ? fmt(user.wallet_balance) : null)
      )
      .catch(() => {})
    return () => ctrl.abort()
  }, [order.user_id])

  return (
    <SectionCard title="Customer">
      <div className="space-y-3">
        {u ? (
          <Link
            to={`/users/${u.id}`}
            className="group flex min-w-0 items-center gap-3"
          >
            <Avatar name={u.full_name || u.username} />
            <div className="min-w-0">
              <p className="truncate font-medium group-hover:text-primary">
                {u.full_name || `@${u.username}`}
                {u.deleted && (
                  <Badge tone="danger" className="ml-2">
                    Deleted
                  </Badge>
                )}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                @{u.username} · {u.email}
              </p>
            </div>
          </Link>
        ) : (
          <p className="text-sm text-muted-foreground">User #{order.user_id}</p>
        )}
        <DetailList
          items={[
            ["Level at purchase", levelName(levels, order.tier_at_purchase)],
            ["Wallet balance", balance ?? "—"],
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
  )
}

function PricingCard({ order }: { order: AdminOrderDetail }) {
  const total = amount(order.total_price)
  const cost = amount(order.cost_usd)
  const margin = amount(order.margin)
  const pct = cost > 0 ? (margin / cost) * 100 : null
  const p = order.pricing ?? {}
  const markup =
    p.markup_type && p.markup_value !== undefined
      ? p.markup_type === "percent"
        ? `${Number(p.markup_value)}%`
        : `${usd4(Number(p.markup_value))} flat`
      : "—"

  return (
    <SectionCard title="Pricing and margin" description="Admins only.">
      <DetailList
        items={[
          [
            "Charged",
            <span key="c">
              {usd4(total)}
              <ApproxLocal
                usd={total}
                className="ml-2 text-xs text-muted-foreground"
              />
            </span>,
          ],
          [
            "Supplier cost",
            <span key="s">
              {usd4(cost)}
              <ApproxLocal
                usd={cost}
                className="ml-2 text-xs text-muted-foreground"
              />
            </span>,
          ],
          [
            "Margin",
            <span
              key="m"
              className={cn(
                "font-semibold tabular-nums",
                margin < 0 ? "text-destructive" : "text-success"
              )}
            >
              {usd4(margin)}
              {pct !== null && ` (${pct.toFixed(1)}%)`}
              <ApproxLocal
                usd={margin}
                className="ml-2 text-xs font-normal text-muted-foreground"
              />
            </span>,
          ],
          ...(p.cost_currency && p.cost_currency !== "USD"
            ? ([
                [
                  "Cost in supplier currency",
                  money(
                    Number(p.cost ?? 0) * Number(p.quantity ?? 1),
                    p.cost_currency
                  ),
                ],
                ["FX rate", p.fx_rate ?? "—"],
              ] as [string, React.ReactNode][])
            : []),
          ["Markup", markup],
          ["Price override", p.override_id ? `#${p.override_id}` : "None"],
          ["Minimum margin applied", p.min_margin_applied ? "Yes" : "No"],
          ["Quoted", p.quoted_at ? fullDateTime(p.quoted_at) : "—"],
        ]}
      />
    </SectionCard>
  )
}

function SupplierCard({
  order,
  isAdmin,
}: {
  order: AdminOrderDetail
  isAdmin: boolean
}) {
  return (
    <SectionCard
      title="Supplier"
      description="Real supplier names are never shown to customers."
    >
      <DetailList
        items={[
          ["Server shown", order.server],
          [
            "Supplier",
            <span key="p" className="inline-flex items-center gap-2">
              {isAdmin ? (
                <Link
                  to="/providers"
                  className="font-medium text-primary hover:underline"
                >
                  {order.provider.slug}
                </Link>
              ) : (
                order.provider.slug
              )}
              {!order.provider.is_enabled && <Badge tone="neutral">Off</Badge>}
            </span>,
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
            order.client_reference ? (
              <Mono key="c" copy>
                {order.client_reference}
              </Mono>
            ) : (
              "—"
            ),
          ],
          ["Service key", <Mono key="k">{order.service_key}</Mono>],
          [
            "Idempotency key",
            order.idempotency_key ? (
              <Mono key="i">{order.idempotency_key}</Mono>
            ) : (
              "—"
            ),
          ],
          ["Status checks", num(order.check_attempts)],
          [
            "Next check",
            order.next_check_at ? dateTime(order.next_check_at) : "—",
          ],
        ]}
      />
    </SectionCard>
  )
}

/* -------------------------------- Timeline --------------------------------- */

/** Machine notes like "recheck_requested" read as words; staff reasons stay as typed. */
const noteText = (note: string) =>
  /^[a-z0-9_]+$/.test(note) ? humanize(note) : note

function actorText(e: OrderEvent) {
  const base = ACTOR_LABEL[e.actor] ?? humanize(e.actor)
  if (e.actor_name) return `${base} · @${e.actor_name}`
  return e.actor_id && (e.actor === "admin" || e.actor === "user")
    ? `${base} #${e.actor_id}`
    : base
}

type TimelineItem =
  | { kind: "event"; at: string; event: OrderEvent }
  | { kind: "call"; at: string; call: OrderSupplierCall }

/**
 * Events and supplier calls in the order they happened. Times only go to the
 * second, so within one second the creation event comes first, then the calls,
 * then the status changes those calls led to.
 */
function timelineItems(
  events: OrderEvent[],
  calls: OrderSupplierCall[]
): TimelineItem[] {
  const rank = (i: TimelineItem) =>
    i.kind === "call" ? 1 : i.event.from_status === null ? 0 : 2
  return [
    ...events.map((event): TimelineItem => ({
      kind: "event",
      at: event.created_at,
      event,
    })),
    ...calls.map((call): TimelineItem => ({
      kind: "call",
      at: call.created_at,
      call,
    })),
  ].sort(
    (a, b) =>
      Date.parse(a.at) - Date.parse(b.at) ||
      rank(a) - rank(b) ||
      (a.kind === "call" && b.kind === "call" ? a.call.id - b.call.id : 0)
  )
}

function SupplierCallItem({ call: c }: { call: OrderSupplierCall }) {
  const hasBodies = c.request !== null || c.response !== null
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-[13px] font-medium">Supplier call</span>
        <Badge tone={c.ok ? "success" : "danger"}>
          {c.status ?? "No answer"}
        </Badge>
        <span className="font-mono text-xs">{c.method}</span>
        <span
          className="min-w-0 truncate font-mono text-xs"
          title={`${c.host}${c.path}`}
        >
          {c.path}
        </span>
        <span className="text-xs text-muted-foreground">
          {c.duration_ms !== null ? `${c.duration_ms} ms · ` : ""}
          {dateTime(c.created_at)}
        </span>
      </div>
      {c.error && (
        <p className="mt-1 text-xs break-words text-destructive">{c.error}</p>
      )}
      {hasBodies && (
        <details className="mt-1.5 text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            Request and response
          </summary>
          <div className="mt-1.5 space-y-2">
            {c.request && (
              <div>
                <p className="mb-1 font-medium text-muted-foreground">
                  Sent to the supplier
                </p>
                <JsonBlock value={c.request} />
              </div>
            )}
            {c.response && (
              <div>
                <p className="mb-1 font-medium text-muted-foreground">
                  The supplier's answer
                </p>
                <JsonBlock value={c.response} />
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  )
}

function Timeline({
  events,
  calls = [],
}: {
  events: OrderEvent[]
  calls?: OrderSupplierCall[]
}) {
  const items = timelineItems(events, calls)
  return (
    <SectionCard
      title="Timeline"
      description={
        calls.length > 0
          ? "Every status change, note and supplier call, who made it and why. Keys are removed from what is shown."
          : "Every status change and note, who made it and why."
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events recorded.</p>
      ) : (
        <ol>
          {items.map((item, i) => {
            const last = i === items.length - 1
            if (item.kind === "call") {
              return (
                <li
                  key={`call-${item.call.id}`}
                  className="relative flex gap-3 pb-5 last:pb-0"
                >
                  {!last && (
                    <span className="absolute top-5 left-[7px] h-full w-px bg-border" />
                  )}
                  <span className="relative mx-[3px] mt-1.5 size-2.5 shrink-0 rounded-[3px] border-2 border-info bg-card" />
                  <SupplierCallItem call={item.call} />
                </li>
              )
            }
            const e = item.event
            const change = e.from_status !== e.to_status
            const data =
              e.data && Object.keys(e.data).length > 0 ? e.data : null
            return (
              <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
                {!last && (
                  <span className="absolute top-5 left-[7px] h-full w-px bg-border" />
                )}
                <span
                  className={cn(
                    "relative mt-1 shrink-0 rounded-full border-2 bg-card",
                    change ? "size-4" : "mx-[3px] mt-1.5 size-2.5",
                    change && last
                      ? "border-primary bg-primary"
                      : "border-input"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {change ? (
                      <StatusBadge status={e.to_status} />
                    ) : (
                      <span className="text-[13px] font-medium">Note</span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {actorText(e)} · {dateTime(e.created_at)}
                    </span>
                  </div>
                  {e.note && (
                    <p className="mt-1 text-sm break-words">
                      {noteText(e.note)}
                    </p>
                  )}
                  {data && (
                    <details className="mt-1.5 text-xs">
                      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                        Event data
                      </summary>
                      <JsonBlock value={data} className="mt-1.5" />
                    </details>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </SectionCard>
  )
}

/* ----------------------------- Complete dialog ----------------------------- */

export function CompleteDialog({
  order,
  open,
  onOpenChange,
  onDone,
}: {
  order: AdminOrderDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: (o: AdminOrderDetail) => void
}) {
  // Fresh fields every time the dialog opens.
  const [session, setSession] = React.useState(0)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession((s) => s + 1)
  }
  return (
    <CompleteDialogBody
      key={session}
      order={order}
      open={open}
      onOpenChange={onOpenChange}
      onDone={onDone}
    />
  )
}

function CompleteDialogBody({
  order,
  open,
  onOpenChange,
  onDone,
}: {
  order: AdminOrderDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: (o: AdminOrderDetail) => void
}) {
  const toast = useToast()
  const fields = useCompletionFields(order)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Mark order #${orderNumber(order.uuid)} complete?`}
      description="Use this when the supplier delivered but our status never updated. The customer is notified and keeps the charge."
      confirmLabel="Mark complete"
      tone="success"
      placeholder="How you confirmed delivery. Shown in the audit log."
      onSubmit={async (reason) => {
        const { payload, error } = fields.build()
        if (error) {
          setFieldError(error)
          throw new Error(error)
        }
        setFieldError(null)
        try {
          onDone(await completeOrder(order.uuid, reason, payload))
          toast.success("Order marked complete", "The customer was notified.")
        } catch (err) {
          toast.error("Couldn't complete", errorMessage(err))
          throw err
        }
      }}
    >
      {fields.node && (
        <div className="space-y-2" onChange={() => setFieldError(null)}>
          {fields.node}
          {fieldError && (
            <p role="alert" className="text-xs text-destructive">
              {fieldError}
            </p>
          )}
        </div>
      )}
    </ReasonDialog>
  )
}
