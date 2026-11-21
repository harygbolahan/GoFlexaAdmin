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
  RefreshCcw,
  ShoppingCart,
  Users,
} from "lucide-react"
import { Card, CardHeader, Segmented } from "@/components/ui/kit"
import { PageHeader } from "@/components/ui/page"
import { verticalLabel } from "@/data/common"
import { ACTIVITY, REVENUE_30D, REVENUE_BY_SERVICE } from "@/data/dashboard"
import { DEPOSITS } from "@/data/finance"
import { ORDERS } from "@/data/orders"
import { PROVIDERS } from "@/data/catalog"
import { REPLACEMENTS, TICKETS } from "@/data/support"
import { usePageTitle } from "@/lib/hooks"
import { num, shortDate, usd, usdRound } from "@/lib/format"
import { cn } from "@/lib/utils"

const LOW_BALANCE_USD = 50

export function DashboardPage() {
  usePageTitle("Dashboard")
  const [range, setRange] = React.useState<"7d" | "30d">("30d")
  const series = range === "7d" ? REVENUE_30D.slice(-7) : REVENUE_30D

  const totalRevenue = series.reduce((s, d) => s + d.revenue, 0)
  const totalOrders = series.reduce((s, d) => s + d.orders, 0)

  const stats = [
    {
      label: "Revenue",
      value: usdRound(totalRevenue),
      delta: 12.4,
      icon: DollarSign,
    },
    {
      label: "Orders",
      value: num(totalOrders),
      delta: 8.1,
      icon: ShoppingCart,
    },
    {
      label: "New users",
      value: num(range === "7d" ? 84 : 362),
      delta: 3.6,
      icon: Users,
    },
    {
      label: "Open tickets",
      value: String(TICKETS.filter((t) => t.status !== "closed").length),
      delta: -22,
      icon: LifeBuoy,
      invert: true,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="How the marketplace is performing."
        actions={
          <Segmented
            label="Date range"
            value={range}
            onChange={setRange}
            options={[
              { value: "7d", label: "7 days" },
              { value: "30d", label: "30 days" },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Revenue"
            description={`${usdRound(totalRevenue)} over the last ${range === "7d" ? "7" : "30"} days`}
          />
          <div className="px-3 pb-4 sm:px-5">
            <RevenueChart data={series} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Revenue by service"
            description="Share of the last 30 days"
          />
          <ServiceBreakdown />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <NeedsAttention />
        <Card className="lg:col-span-3">
          <CardHeader
            title="Recent activity"
            description="Admin and system events"
            action={
              <Link
                to="/audit-logs"
                className="text-[13px] font-medium text-primary hover:underline"
              >
                Audit log
              </Link>
            }
          />
          <ul className="divide-y px-5 pb-2">
            {ACTIVITY.map((a) => {
              const row = (
                <>
                  <span
                    className={cn(
                      "size-2 shrink-0 rounded-full",
                      a.tone === "success" && "bg-success",
                      a.tone === "info" && "bg-info",
                      a.tone === "warning" && "bg-warning",
                      a.tone === "danger" && "bg-destructive"
                    )}
                  />
                  <p className="min-w-0 flex-1 truncate text-sm">{a.text}</p>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {a.time}
                  </span>
                </>
              )
              return (
                <li key={a.id}>
                  {a.to ? (
                    <Link
                      to={a.to}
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
        </Card>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  invert,
}: {
  label: string
  value: string
  delta: number
  icon: React.ElementType
  /** For metrics where down is good (e.g. open tickets). */
  invert?: boolean
}) {
  const up = delta >= 0
  const good = invert ? !up : up
  const Arrow = up ? ArrowUpRight : ArrowDownRight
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
      <p className="mt-3 font-heading text-2xl font-semibold sm:text-[28px]">
        {value}
      </p>
      <p
        className={cn(
          "mt-1 flex items-center gap-1 text-xs font-medium",
          good ? "text-success" : "text-destructive"
        )}
      >
        <Arrow className="size-3.5" />
        {Math.abs(delta)}%
        <span className="font-normal text-muted-foreground">
          vs previous period
        </span>
      </p>
    </Card>
  )
}

/* ---------------------------- Needs attention ------------------------------ */

function NeedsAttention() {
  const items = [
    {
      label: "Orders needing review",
      count: ORDERS.filter((o) => o.status === "needs_review").length,
      to: "/orders?status=needs_review",
      icon: ShoppingCart,
    },
    {
      label: "Deposits needing review",
      count: DEPOSITS.filter((d) => d.status === "needs_review").length,
      to: "/deposits?status=needs_review",
      icon: Banknote,
    },
    {
      label: "Tickets waiting on us",
      count: TICKETS.filter(
        (t) => t.status === "awaiting_staff" || t.status === "open"
      ).length,
      to: "/support",
      icon: LifeBuoy,
    },
    {
      label: "Open replacements",
      count: REPLACEMENTS.filter(
        (r) => r.status === "open" || r.status === "supplier_pending"
      ).length,
      to: "/accounts/replacements",
      icon: RefreshCcw,
    },
    {
      label: "Suppliers with low balance",
      count: PROVIDERS.filter(
        (p) =>
          p.balance?.currency === "USD" && p.balance.amount < LOW_BALANCE_USD
      ).length,
      to: "/providers",
      icon: AlertTriangle,
    },
  ]
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Needs attention"
        description="Work waiting for a person"
      />
      <ul className="divide-y px-2 pb-2">
        {items.map((i) => (
          <li key={i.label}>
            <Link
              to={i.to}
              className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors hover:bg-muted/50"
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg",
                  i.count > 0
                    ? "bg-warning/15 text-warning"
                    : "bg-muted text-muted-foreground"
                )}
              >
                <i.icon className="size-4" />
              </span>
              <span className="flex-1">{i.label}</span>
              <span className="font-heading text-base font-semibold tabular-nums">
                {i.count}
              </span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* -------------------------------- Chart ----------------------------------- */

const W = 720
const H = 260
const PAD = { top: 16, right: 12, bottom: 28, left: 46 }

function RevenueChart({
  data,
}: {
  data: { date: string; revenue: number; orders: number }[]
}) {
  const [hover, setHover] = React.useState<number | null>(null)
  const gradId = React.useId()

  const max = Math.ceil(Math.max(...data.map((d) => d.revenue)) / 200) * 200
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const x = (i: number) =>
    PAD.left + (data.length === 1 ? 0 : (i / (data.length - 1)) * innerW)
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH

  const line = data
    .map(
      (d, i) =>
        `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.revenue).toFixed(1)}`
    )
    .join(" ")
  const area = `${line} L${x(data.length - 1).toFixed(1)},${PAD.top + innerH} L${x(0).toFixed(1)},${PAD.top + innerH} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t))
  const labelEvery = data.length > 10 ? 5 : 1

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
          aria-label="Daily revenue chart"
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
                {t >= 1000 ? `$${t / 1000}k` : `$${t}`}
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
                {shortDate(d.date)}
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
                cy={y(point.revenue)}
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
            style={{ left: `${(x(hover) / W) * 100}%` }}
          >
            <p className="font-semibold">{shortDate(point.date)}</p>
            <p className="text-muted-foreground">
              {usd(point.revenue)} · {point.orders} orders
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function ServiceBreakdown() {
  const total = REVENUE_BY_SERVICE.reduce((s, r) => s + r.value, 0)
  const colors = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
  ]
  return (
    <div className="space-y-4 px-5 pb-5">
      {/* Stacked share bar */}
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-muted"
        aria-hidden
      >
        {REVENUE_BY_SERVICE.map((r, i) => (
          <div
            key={r.key}
            style={{
              width: `${(r.value / total) * 100}%`,
              background: colors[i],
            }}
          />
        ))}
      </div>
      <ul className="space-y-3">
        {REVENUE_BY_SERVICE.map((r, i) => (
          <li key={r.key} className="flex items-center gap-3 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: colors[i] }}
            />
            <span className="flex-1 truncate">{verticalLabel(r.key)}</span>
            <span className="font-medium">{usdRound(r.value)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground">
              {Math.round((r.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
