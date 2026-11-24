import * as React from "react"
import { Link } from "react-router-dom"
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  ChevronRight,
  DollarSign,
  LifeBuoy,
  Loader2,
  Minus,
  PiggyBank,
  RefreshCcw,
  RotateCw,
  ShoppingCart,
  Users,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, Segmented } from "@/components/ui/kit"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { verticalLabel, type Vertical } from "@/data/common"
import { errorMessage } from "@/lib/api/client"
import {
  getDashboard,
  getRecentAudit,
  getSupplierBalances,
  type AuditEntry,
  type Dashboard,
  type DashboardRange,
  type SeriesPoint,
  type SupplierBalances,
} from "@/lib/api/dashboard"
import { describeAudit } from "@/lib/audit"
import { usePageTitle } from "@/lib/hooks"
import { money, num, usd, usdRound } from "@/lib/format"
import { cn } from "@/lib/utils"

const REFRESH_MS = 60_000

const RANGES: { value: DashboardRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
]

const isAbort = (err: unknown) =>
  err instanceof DOMException && err.name === "AbortError"

/** "2026-11-22" (a UTC day) -> "Nov 22". */
const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })

function timeAgo(iso: string): string {
  const seconds = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  )
  if (seconds < 60) return "just now"
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  return days < 30
    ? `${days}d ago`
    : new Date(iso).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
}

/** Change against the previous period in %, or null when there was nothing to compare with. */
function change(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

/* --------------------------------- Page ----------------------------------- */

export function DashboardPage() {
  usePageTitle("Dashboard")
  const { isAdmin } = useAuth()
  const [range, setRange] = React.useState<DashboardRange>("30d")
  const [data, setData] = React.useState<Dashboard | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  /** The range + refresh the last finished request was for; loading until it matches. */
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [balances, setBalances] = React.useState<SupplierBalances | null>(null)
  const [balancesError, setBalancesError] = React.useState<string | null>(null)
  const [activity, setActivity] = React.useState<AuditEntry[] | null>(null)
  const [activityError, setActivityError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const requestKey = `${range}:${tick}`
  const loading = settledKey !== requestKey

  // The period numbers: on load, on a range change, on refresh.
  React.useEffect(() => {
    const ctrl = new AbortController()
    getDashboard(range, ctrl.signal)
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch(
        (err) =>
          !isAbort(err) &&
          setError(errorMessage(err, "Couldn't load the dashboard."))
      )
      .finally(() => !ctrl.signal.aborted && setSettledKey(`${range}:${tick}`))
    return () => ctrl.abort()
  }, [range, tick])

  // Admin-only panels don't depend on the range.
  React.useEffect(() => {
    if (!isAdmin) return
    const ctrl = new AbortController()
    getSupplierBalances(ctrl.signal)
      .then((b) => {
        setBalances(b)
        setBalancesError(null)
      })
      .catch(
        (err) =>
          !isAbort(err) &&
          setBalancesError(
            errorMessage(err, "Couldn't check supplier balances.")
          )
      )
    getRecentAudit(8, ctrl.signal)
      .then((a) => {
        setActivity(a)
        setActivityError(null)
      })
      .catch(
        (err) =>
          !isAbort(err) &&
          setActivityError(errorMessage(err, "Couldn't load recent activity."))
      )
    return () => ctrl.abort()
  }, [isAdmin, tick])

  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setTick((t) => t + 1)
    }, REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])

  const refresh = () => setTick((t) => t + 1)
  const showMoney = data?.can_see_money === true

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="How the marketplace is performing. Days are in UTC."
        actions={
          <div className="flex items-center gap-2">
            <Segmented
              label="Date range"
              value={range}
              onChange={setRange}
              options={RANGES}
            />
            <Button
              variant="outline"
              size="icon-sm"
              onClick={refresh}
              disabled={loading}
              aria-label="Refresh"
              title="Refresh"
            >
              {loading ? <Loader2 className="animate-spin" /> : <RotateCw />}
            </Button>
          </div>
        }
      />

      {error && (
        <Notice
          tone="danger"
          title={
            data
              ? "Couldn't refresh the dashboard"
              : "Couldn't load the dashboard"
          }
        >
          {error}{" "}
          <button
            type="button"
            onClick={refresh}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </Notice>
      )}

      {!data ? (
        error ? null : (
          <DashboardSkeleton />
        )
      ) : (
        <>
          <StatCards data={data} />

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className={showMoney ? "lg:col-span-2" : "lg:col-span-3"}>
              <TrendHeader data={data} />
              <div className="px-3 pb-4 sm:px-5">
                <TrendChart
                  data={data.series}
                  metric={showMoney ? "revenue" : "orders"}
                />
              </div>
            </Card>
            {showMoney && (
              <Card>
                <CardHeader
                  title="Revenue by service"
                  description={`Share of the last ${data.days} days`}
                />
                <ServiceBreakdown data={data} />
              </Card>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <NeedsAttention
              data={data}
              isAdmin={isAdmin}
              balances={balances}
              balancesError={balancesError}
              className={isAdmin ? "lg:col-span-2" : "lg:col-span-5"}
            />
            {isAdmin && (
              <RecentActivity entries={activity} error={activityError} />
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <LatestOrders data={data} className="lg:col-span-3" />
            <LatestDeposits data={data} className="lg:col-span-2" />
          </div>
        </>
      )}
    </div>
  )
}

/* ------------------------------- Stat cards -------------------------------- */

function StatCards({ data }: { data: Dashboard }) {
  const { totals } = data
  const stats: {
    label: string
    value: string
    current: number
    previous: number
    icon: React.ElementType
  }[] = []

  if (totals.revenue) {
    const cur = Number(totals.revenue.current.amount)
    const prev = Number(totals.revenue.previous.amount)
    stats.push({
      label: "Revenue",
      value: usd(cur),
      current: cur,
      previous: prev,
      icon: DollarSign,
    })
  }
  if (totals.profit) {
    const cur = Number(totals.profit.current.amount)
    const prev = Number(totals.profit.previous.amount)
    stats.push({
      label: "Profit",
      value: usd(cur),
      current: cur,
      previous: prev,
      icon: PiggyBank,
    })
  }
  stats.push(
    {
      label: "Orders",
      value: num(totals.orders.current),
      current: totals.orders.current,
      previous: totals.orders.previous,
      icon: ShoppingCart,
    },
    {
      label: "New users",
      value: num(totals.new_users.current),
      current: totals.new_users.current,
      previous: totals.new_users.previous,
      icon: Users,
    }
  )

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4",
        stats.length > 2 && "xl:grid-cols-4"
      )}
    >
      {stats.map((s) => (
        <StatCard key={s.label} {...s} days={data.days} />
      ))}
    </div>
  )
}

function StatCard({
  label,
  value,
  current,
  previous,
  days,
  icon: Icon,
}: {
  label: string
  value: string
  current: number
  previous: number
  days: number
  icon: React.ElementType
}) {
  const delta = change(current, previous)
  const Arrow =
    delta === null || delta > 0
      ? ArrowUpRight
      : delta < 0
        ? ArrowDownRight
        : Minus
  const tone =
    delta === null || delta > 0
      ? "text-success"
      : delta < 0
        ? "text-destructive"
        : "text-muted-foreground"

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-muted-foreground">
          {label}
        </span>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-3 truncate font-heading text-2xl font-semibold tabular-nums sm:text-[28px]">
        {value}
      </p>
      <p
        className={cn(
          "mt-1 flex flex-wrap items-center gap-x-1 text-xs font-medium",
          tone
        )}
        title={`Previous ${days} days: ${label === "Revenue" || label === "Profit" ? usd(previous) : num(previous)}`}
      >
        <Arrow className="size-3.5" />
        {delta === null
          ? "New"
          : `${Math.abs(delta) >= 10 ? Math.round(Math.abs(delta)) : Math.abs(delta).toFixed(1)}%`}
        <span className="font-normal text-muted-foreground">
          vs previous {days} days
        </span>
      </p>
    </Card>
  )
}

/* -------------------------------- Trend chart ------------------------------ */

function TrendHeader({ data }: { data: Dashboard }) {
  if (data.totals.revenue) {
    return (
      <CardHeader
        title="Revenue"
        description={`${usd(Number(data.totals.revenue.current.amount))} over the last ${data.days} days`}
      />
    )
  }
  return (
    <CardHeader
      title="Orders"
      description={`${num(data.totals.orders.current)} over the last ${data.days} days`}
    />
  )
}

const W = 720
const H = 260
const PAD = { top: 16, right: 12, bottom: 28, left: 50 }

/** A round axis top: 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(value: number): number {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * power) return step * power
  }
  return 10 * power
}

export function TrendChart({
  data,
  metric,
}: {
  data: SeriesPoint[]
  metric: "revenue" | "orders"
}) {
  const [hover, setHover] = React.useState<number | null>(null)
  const gradId = React.useId()

  const value = (d: SeriesPoint) =>
    metric === "revenue" ? Math.max(0, Number(d.revenue ?? 0)) : d.orders
  const max = niceMax(Math.max(...data.map(value)))
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i: number) =>
    PAD.left + (data.length === 1 ? 0 : (i / (data.length - 1)) * innerW)
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH

  const line = data
    .map(
      (d, i) =>
        `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(value(d)).toFixed(1)}`
    )
    .join(" ")
  const area = `${line} L${x(data.length - 1).toFixed(1)},${PAD.top + innerH} L${x(0).toFixed(1)},${PAD.top + innerH} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => max * t)
  const labelEvery = Math.max(1, Math.ceil(data.length / 6))
  const tickLabel = (t: number) =>
    metric === "orders"
      ? num(Math.round(t * 10) / 10)
      : t >= 1000
        ? `$${Math.round((t / 1000) * 10) / 10}k`
        : `$${Math.round(t * 100) / 100}`

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const vx = ((e.clientX - rect.left) / rect.width) * W
    const i = Math.round(((vx - PAD.left) / innerW) * (data.length - 1))
    setHover(Math.min(data.length - 1, Math.max(0, i)))
  }

  const point = hover !== null ? data[hover] : null

  return (
    // On narrow screens keep the chart readable and let it scroll sideways instead of shrinking the labels.
    <div className="-mx-1 scrollbar-thin overflow-x-auto px-1">
      <div className="relative min-w-[560px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-pan-y"
          role="img"
          aria-label={
            metric === "revenue" ? "Daily revenue chart" : "Daily orders chart"
          }
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                strokeDasharray={t === 0 ? undefined : "3 4"}
              />
              <text
                x={PAD.left - 8}
                y={y(t) + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--muted-foreground)"
              >
                {tickLabel(t)}
              </text>
            </g>
          ))}

          {data.map((d, i) =>
            i % labelEvery === 0 || i === data.length - 1 ? (
              <text
                key={d.date}
                x={x(i)}
                y={H - 8}
                textAnchor={
                  i === data.length - 1 ? "end" : i === 0 ? "start" : "middle"
                }
                fontSize="11"
                fill="var(--muted-foreground)"
              >
                {dayLabel(d.date)}
              </text>
            ) : null
          )}

          <path d={area} fill={`url(#${gradId})`} />
          <path
            d={line}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {hover !== null && point && (
            <g>
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                stroke="var(--muted-foreground)"
                strokeOpacity="0.4"
                strokeDasharray="3 3"
              />
              <circle
                cx={x(hover)}
                cy={y(value(point))}
                r="5"
                fill="var(--card)"
                stroke="var(--chart-1)"
                strokeWidth="2.5"
              />
            </g>
          )}
        </svg>

        {hover !== null && point && (
          <div
            className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg"
            style={{
              left: `${Math.min(88, Math.max(12, (x(hover) / W) * 100))}%`,
            }}
          >
            <p className="font-semibold">{dayLabel(point.date)}</p>
            {point.revenue !== undefined ? (
              <>
                <p className="text-muted-foreground">
                  {usd(Number(point.revenue))} · {num(point.orders)}{" "}
                  {point.orders === 1 ? "order" : "orders"}
                </p>
                <p className="text-muted-foreground">
                  Profit {usd(Number(point.profit ?? 0))}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">
                {num(point.orders)} {point.orders === 1 ? "order" : "orders"}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ---------------------------- Revenue by service --------------------------- */

const SHARE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
]

function ServiceBreakdown({ data }: { data: Dashboard }) {
  const rows = (data.by_vertical ?? []).map((r) => ({
    key: r.vertical,
    revenue: Number(r.revenue.amount),
    profit: Number(r.profit.amount),
    orders: r.orders,
  }))
  const total = rows.reduce((s, r) => s + Math.max(0, r.revenue), 0)

  if (rows.length === 0) {
    return (
      <p className="px-5 pb-5 text-sm text-muted-foreground">
        No sales in this period yet.
      </p>
    )
  }

  return (
    <div className="space-y-4 px-5 pb-5">
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-muted"
        aria-hidden
      >
        {total > 0 &&
          rows.map((r, i) => (
            <div
              key={r.key}
              style={{
                width: `${(Math.max(0, r.revenue) / total) * 100}%`,
                background: SHARE_COLORS[i % SHARE_COLORS.length],
              }}
            />
          ))}
      </div>
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-3 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: SHARE_COLORS[i % SHARE_COLORS.length] }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                {verticalLabel(r.key as Vertical)}
              </span>
              <span className="block text-xs text-muted-foreground">
                {num(r.orders)} {r.orders === 1 ? "order" : "orders"} · profit{" "}
                {usdRound(r.profit)}
              </span>
            </span>
            <span className="font-medium tabular-nums">
              {usdRound(r.revenue)}
            </span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
              {total > 0
                ? Math.round((Math.max(0, r.revenue) / total) * 100)
                : 0}
              %
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------------------------- Needs attention ------------------------------ */

function NeedsAttention({
  data,
  isAdmin,
  balances,
  balancesError,
  className,
}: {
  data: Dashboard
  isAdmin: boolean
  balances: SupplierBalances | null
  balancesError: string | null
  className?: string
}) {
  const a = data.attention
  const items = [
    {
      label: "Orders needing review",
      count: a.orders_needs_review,
      to: "/orders?status=needs_review",
      icon: ShoppingCart,
    },
    {
      label: "Deposits needing review",
      count: a.deposits_needs_review,
      to: "/deposits?status=needs_review",
      icon: Banknote,
    },
    {
      label: "Tickets waiting on us",
      count: a.tickets_waiting,
      to: "/support",
      icon: LifeBuoy,
    },
    {
      label: "Open replacements",
      count: a.replacements_open,
      to: "/accounts/replacements",
      icon: RefreshCcw,
    },
  ]

  return (
    <Card className={className}>
      <CardHeader
        title="Needs attention"
        description="Work waiting for a person"
      />
      <ul className="divide-y px-2 pb-2">
        {items.map((i) => (
          <li key={i.label}>
            <AttentionRow
              label={i.label}
              count={i.count}
              to={i.to}
              icon={i.icon}
            />
          </li>
        ))}
        {isAdmin && (
          <li>
            <SupplierBalanceRow balances={balances} error={balancesError} />
          </li>
        )}
      </ul>
    </Card>
  )
}

function AttentionRow({
  label,
  count,
  to,
  icon: Icon,
  detail,
}: {
  label: string
  count: React.ReactNode
  to: string
  icon: React.ElementType
  detail?: React.ReactNode
}) {
  const active = typeof count === "number" && count > 0
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors hover:bg-muted/50"
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          active
            ? "bg-warning/15 text-warning"
            : "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {detail && (
          <span className="block text-xs text-muted-foreground">{detail}</span>
        )}
      </span>
      <span className="font-heading text-base font-semibold tabular-nums">
        {count}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  )
}

function SupplierBalanceRow({
  balances,
  error,
}: {
  balances: SupplierBalances | null
  error: string | null
}) {
  if (!balances) {
    return (
      <AttentionRow
        label="Suppliers with low balance"
        count={
          error ? (
            "–"
          ) : (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          )
        }
        to="/providers"
        icon={AlertTriangle}
        detail={error ?? "Checking with each supplier…"}
      />
    )
  }

  const low = balances.suppliers.filter((s) => s.status === "low")
  const unread = balances.suppliers.filter(
    (s) => s.status === "unavailable"
  ).length
  const noRate = balances.suppliers.filter((s) => s.status === "no_rate").length
  const notes: string[] = []
  if (low.length > 0) {
    notes.push(
      low
        .map((s) =>
          `${s.label} (${verticalLabel(s.vertical as Vertical)}) ${s.balance ? money(Number(s.balance.amount), s.balance.currency) : ""}`.trim()
        )
        .join(", ")
    )
  }
  if (unread > 0) notes.push(`${unread} couldn't be read`)
  if (noRate > 0) notes.push(`${noRate} need an FX rate`)
  if (notes.length === 0) {
    notes.push(
      balances.suppliers.length === 0
        ? "No enabled supplier reports a balance"
        : `All above ${usd(Number(balances.threshold.amount))}`
    )
  }

  return (
    <AttentionRow
      label="Suppliers with low balance"
      count={balances.low_count}
      to="/providers"
      icon={AlertTriangle}
      detail={notes.join(" · ")}
    />
  )
}

/* ----------------------------- Recent activity ----------------------------- */

const TONE_DOT = {
  success: "bg-success",
  info: "bg-info",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const

function RecentActivity({
  entries,
  error,
}: {
  entries: AuditEntry[] | null
  error: string | null
}) {
  return (
    <Card className="lg:col-span-3">
      <CardHeader
        title="Recent activity"
        description="The latest staff actions"
        action={
          <Link
            to="/audit-logs"
            className="text-[13px] font-medium text-primary hover:underline"
          >
            Audit log
          </Link>
        }
      />
      {entries === null ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          {error ?? <Loader2 className="size-4 animate-spin" />}
        </p>
      ) : entries.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          No staff actions yet.
        </p>
      ) : (
        <ul className="divide-y px-5 pb-2">
          {entries.map((entry) => {
            const { text, tone, to } = describeAudit(entry)
            const row = (
              <>
                <span
                  className={cn("size-2 shrink-0 rounded-full", TONE_DOT[tone])}
                />
                <p className="min-w-0 flex-1 truncate text-sm" title={text}>
                  {text}
                </p>
                <span
                  className="shrink-0 text-xs text-muted-foreground"
                  title={new Date(entry.created_at).toLocaleString()}
                >
                  {timeAgo(entry.created_at)}
                </span>
              </>
            )
            return (
              <li key={entry.id}>
                {to ? (
                  <Link
                    to={to}
                    className="flex items-center gap-3 py-3 transition-colors hover:text-primary"
                  >
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 py-3">{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/* ------------------------------ Latest orders ------------------------------ */

function LatestOrders({
  data,
  className,
}: {
  data: Dashboard
  className?: string
}) {
  const rows = data.recent_orders ?? []
  return (
    <Card className={className}>
      <CardHeader
        title="Latest orders"
        description="The newest purchases, as they come in"
        action={
          <Link
            to="/orders"
            className="text-[13px] font-medium text-primary hover:underline"
          >
            All orders
          </Link>
        }
      />
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          No orders yet.
        </p>
      ) : (
        <ul className="divide-y px-5 pb-2">
          {rows.map((o) => (
            <li key={o.uuid}>
              <Link
                to={`/orders/${o.uuid}`}
                className="flex items-center gap-3 py-3 transition-colors hover:text-primary"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {o.description}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {verticalLabel(o.vertical as Vertical)}
                    {o.user && ` · @${o.user.username}`}
                    {o.created_at && ` · ${timeAgo(o.created_at)}`}
                  </p>
                </div>
                {o.total_price && (
                  <span className="text-sm tabular-nums">
                    {money(
                      Number(o.total_price.amount),
                      o.total_price.currency
                    )}
                  </span>
                )}
                <StatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function LatestDeposits({
  data,
  className,
}: {
  data: Dashboard
  className?: string
}) {
  const rows = data.recent_deposits ?? []
  const held = data.customer_balances
  return (
    <Card className={className}>
      <CardHeader
        title="Latest deposits"
        description={
          held
            ? `${usd(Number(held.total.amount))} held for customers in ${num(held.funded_wallets)} wallets`
            : "The newest wallet funding"
        }
        action={
          <Link
            to={held ? "/wallets" : "/deposits"}
            className="text-[13px] font-medium text-primary hover:underline"
          >
            {held ? "Wallets" : "All deposits"}
          </Link>
        }
      />
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          No deposits yet.
        </p>
      ) : (
        <ul className="divide-y px-5 pb-2">
          {rows.map((d) => {
            const shown = d.usd_credited ?? d.requested_amount
            return (
              <li key={d.id}>
                <Link
                  to={`/deposits/${d.id}`}
                  className="flex items-center gap-3 py-3 transition-colors hover:text-primary"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {d.user ? `@${d.user.username}` : `Deposit #${d.id}`}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {d.gateway}
                      {d.created_at && ` · ${timeAgo(d.created_at)}`}
                    </p>
                  </div>
                  {shown && (
                    <span className="text-sm tabular-nums">
                      {money(Number(shown.amount), shown.currency)}
                    </span>
                  )}
                  <StatusBadge status={d.status} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/* -------------------------------- Skeleton --------------------------------- */

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[124px] animate-pulse rounded-2xl border bg-muted/40"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-[340px] animate-pulse rounded-2xl border bg-muted/40 lg:col-span-2" />
        <div className="h-[340px] animate-pulse rounded-2xl border bg-muted/40" />
      </div>
    </div>
  )
}
