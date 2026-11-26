import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Download,
  Loader2,
  PiggyBank,
  Receipt,
  RotateCw,
  Truck,
} from "lucide-react"
import { ApproxLocal } from "@/components/approx-local"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, Input, Select } from "@/components/ui/kit"
import { Notice, PageHeader } from "@/components/ui/page"
import { verticalLabel, type Vertical } from "@/data/common"
import { errorMessage } from "@/lib/api/client"
import type { ApiMoney, SeriesPoint } from "@/lib/api/dashboard"
import {
  getProfitReport,
  type ProfitReport,
  type ProfitRow,
  type ProfitTotals,
} from "@/lib/api/reports"
import { downloadCsv } from "@/lib/csv"
import { money, num, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { TrendChart } from "@/pages/dashboard"

/** A calendar day in UTC, "YYYY-MM-DD". */
const utcDay = (d: Date) => d.toISOString().slice(0, 10)

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return utcDay(d)
}

type Preset =
  "today" | "yesterday" | "7d" | "30d" | "month" | "last_month" | "custom"

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Pick dates" },
]

function presetRange(preset: Preset): [string, string] | null {
  const today = utcDay(new Date())
  const firstOfMonth = `${today.slice(0, 8)}01`
  switch (preset) {
    case "today":
      return [today, today]
    case "yesterday":
      return [addDays(today, -1), addDays(today, -1)]
    case "7d":
      return [addDays(today, -6), today]
    case "30d":
      return [addDays(today, -29), today]
    case "month":
      return [firstOfMonth, today]
    case "last_month": {
      const end = addDays(firstOfMonth, -1)
      return [`${end.slice(0, 8)}01`, end]
    }
    default:
      return null
  }
}

const SERVICE_LABELS: Record<string, string> = { airtime: "Airtime" }
const serviceLabel = (key: string) =>
  SERVICE_LABELS[key] ?? verticalLabel(key as Vertical)

const amt = (m: ApiMoney | undefined) => Number(m?.amount ?? 0)

function change(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

/**
 * BitraHQ's Profit Analysis: funding, sales, supplier cost and profit for
 * any days, split by service and supplier, against the days just before.
 * Admins only. Days are UTC.
 */
export function ProfitPage() {
  usePageTitle("Profit analysis")
  const [params, setParams] = useSearchParams()
  const preset = (params.get("range") ?? "today") as Preset
  const custom = presetRange(preset) === null
  const [from, to] = presetRange(preset) ?? [
    params.get("from") ?? utcDay(new Date()),
    params.get("to") ?? utcDay(new Date()),
  ]

  const [data, setData] = React.useState<ProfitReport | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const key = `${from}:${to}:${tick}`
  const [settled, setSettled] = React.useState<string | null>(null)
  const loading = settled !== key

  React.useEffect(() => {
    const ctrl = new AbortController()
    getProfitReport(from, to, ctrl.signal)
      .then((r) => {
        setData(r)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load the report."))
      })
      .finally(
        () => !ctrl.signal.aborted && setSettled(`${from}:${to}:${tick}`)
      )
    return () => ctrl.abort()
  }, [from, to, tick])

  const setRange = (value: Preset) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set("range", value)
        if (value === "custom") {
          next.set("from", from)
          next.set("to", to)
        } else {
          next.delete("from")
          next.delete("to")
        }
        return next
      },
      { replace: true }
    )

  const setDate = (which: "from" | "to", value: string) =>
    value &&
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set("range", "custom")
        next.set("from", which === "from" ? value : from)
        next.set("to", which === "to" ? value : to)
        return next
      },
      { replace: true }
    )

  const exportCsv = () => {
    if (!data) return
    const rows = (
      list: ProfitRow[],
      label: (r: ProfitRow) => string,
      group: string
    ) =>
      list.map((r) => [
        group,
        label(r),
        r.orders,
        r.sales.amount,
        r.refunds.amount,
        r.revenue.amount,
        r.cost.amount,
        r.profit.amount,
        r.margin_pct ?? "",
      ])
    downloadCsv(
      `profit-${data.from}-to-${data.to}.csv`,
      [
        "group",
        "name",
        "orders",
        "sales",
        "refunds",
        "revenue",
        "cost",
        "profit",
        "margin_pct",
      ],
      [
        [
          "total",
          "All services",
          data.totals.orders,
          data.totals.sales.amount,
          data.totals.refunds.amount,
          data.totals.revenue.amount,
          data.totals.cost.amount,
          data.totals.profit.amount,
          data.totals.margin_pct ?? "",
        ],
        ...rows(
          data.by_service,
          (r) => serviceLabel(r.service ?? ""),
          "service"
        ),
        ...rows(
          data.by_supplier,
          (r) => `${r.label ?? ""} (${r.slug ?? ""})`,
          "supplier"
        ),
      ]
    )
  }

  const series: SeriesPoint[] = (data?.series ?? []).map((p) => ({
    date: p.date,
    orders: p.orders,
    revenue: p.revenue,
    profit: p.profit,
  }))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profit analysis"
        description="What came in, what suppliers cost and what was left, for any days. Days are in UTC; orders count on the day they were placed."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Date range"
              value={preset}
              onChange={(e) => setRange(e.target.value as Preset)}
              className="w-40"
            >
              {PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
            {custom && (
              <>
                <Input
                  type="date"
                  aria-label="From"
                  value={from}
                  max={to}
                  onChange={(e) => setDate("from", e.target.value)}
                  className="w-40"
                />
                <Input
                  type="date"
                  aria-label="To"
                  value={to}
                  min={from}
                  onChange={(e) => setDate("to", e.target.value)}
                  className="w-40"
                />
              </>
            )}
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Refresh"
              title="Refresh"
              onClick={() => setTick((t) => t + 1)}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" /> : <RotateCw />}
            </Button>
            <Button variant="outline" onClick={exportCsv} disabled={!data}>
              <Download /> Export CSV
            </Button>
          </div>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load the report">
          {error}
        </Notice>
      )}

      {!data ? (
        !error && (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        )
      ) : (
        <div
          className={cn(
            "space-y-6 transition-opacity",
            loading && "opacity-60"
          )}
        >
          <Totals report={data} />

          {data.days > 1 && (
            <Card>
              <CardHeader
                title="Day by day"
                description="Revenue per day; hover for orders and profit."
              />
              <div className="px-3 pb-4 sm:px-5">
                <TrendChart data={series} metric="revenue" />
              </div>
            </Card>
          )}

          <BreakdownTable
            title="By service"
            description="Airtime is shown apart from data bundles."
            rows={data.by_service}
            name={(r) => serviceLabel(r.service ?? "")}
            total={data.totals}
          />
          <BreakdownTable
            title="By supplier"
            description="Which supplier the orders went to."
            rows={data.by_supplier}
            name={(r) => (
              <span>
                {r.label ?? `Supplier #${r.provider_id}`}{" "}
                <span className="text-xs text-muted-foreground">
                  {r.slug} · {serviceLabel(r.vertical ?? "")}
                </span>
              </span>
            )}
          />
          <BreakdownTable
            title="Most profitable items"
            description="The ten services that made the most."
            rows={data.top_items}
            name={(r) => (
              <span>
                {r.description}{" "}
                <span className="font-mono text-[11px] text-muted-foreground">
                  {r.service_key}
                </span>
              </span>
            )}
          />
        </div>
      )}
    </div>
  )
}

function Totals({ report }: { report: ProfitReport }) {
  const t = report.totals
  const p = report.previous.totals
  const cards = [
    {
      label: "Funding",
      icon: Banknote,
      value: amt(t.funding),
      previous: amt(p.funding),
      note: `${num(t.deposits ?? 0)} deposit${t.deposits === 1 ? "" : "s"} credited`,
      link: "/deposits?status=paid",
    },
    {
      label: "Sales",
      icon: Receipt,
      value: amt(t.revenue),
      previous: amt(p.revenue),
      note: `${num(t.orders)} orders · ${usd(amt(t.refunds))} refunded`,
      link: "/orders",
    },
    {
      label: "Supplier cost",
      icon: Truck,
      value: amt(t.cost),
      previous: amt(p.cost),
      note: "What we paid suppliers",
    },
    {
      label: "Net profit",
      icon: PiggyBank,
      value: amt(t.profit),
      previous: amt(p.profit),
      note: t.margin_pct === null ? "No sales" : `${t.margin_pct}% margin`,
    },
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => {
          const delta = change(c.value, c.previous)
          const Icon = c.icon
          const body = (
            <Card className="h-full p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  {c.label}
                </span>
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="mt-2 font-heading text-2xl font-semibold tabular-nums">
                {usd(c.value)}
              </p>
              <ApproxLocal
                usd={c.value}
                className="block text-xs text-muted-foreground"
              />
              <p className="mt-1 text-xs text-muted-foreground">{c.note}</p>
              <p
                className={cn(
                  "mt-1 flex items-center gap-1 text-xs font-medium",
                  delta === null || delta === 0
                    ? "text-muted-foreground"
                    : delta > 0
                      ? "text-success"
                      : "text-destructive"
                )}
              >
                {delta !== null && delta > 0 && (
                  <ArrowUpRight className="size-3.5" />
                )}
                {delta !== null && delta < 0 && (
                  <ArrowDownRight className="size-3.5" />
                )}
                {delta === null
                  ? `New vs ${usd(c.previous)} before`
                  : `${delta > 0 ? "+" : ""}${Math.round(delta)}% vs ${usd(c.previous)} before`}
              </p>
            </Card>
          )
          return c.link ? (
            <Link
              key={c.label}
              to={c.link}
              className="block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {body}
            </Link>
          ) : (
            <div key={c.label}>{body}</div>
          )
        })}
      </div>
      <SpreadCard report={report} />
      <p className="text-xs text-muted-foreground">
        Naira figures are approximate: today's market rate, without the spread.
      </p>
      <p className="text-xs text-muted-foreground">
        Compared with {report.previous.from}
        {report.previous.to !== report.previous.from &&
          ` to ${report.previous.to}`}
        , the {report.days === 1 ? "day" : `${report.days} days`} before.
      </p>
    </div>
  )
}

function SpreadCard({ report }: { report: ProfitReport }) {
  const s = report.spread_profit
  const usdAmount = amt(s.usd)
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div>
          <span className="text-[13px] font-medium text-muted-foreground">
            FX spread earned on deposits
          </span>
          <p className="mt-1 font-heading text-2xl font-semibold tabular-nums">
            {s.display === null
              ? usd(usdAmount)
              : money(Number(s.display.amount), s.display.currency)}
          </p>
          {s.display !== null && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {usd(usdAmount)}
            </p>
          )}
        </div>
        <p className="max-w-md text-xs text-muted-foreground">
          {num(s.deposits)} deposit{s.deposits === 1 ? "" : "s"} in another
          currency. This is before payment-provider fees and conversion costs
          {s.estimated_deposits > 0 &&
            `, and ${num(s.estimated_deposits)} of them used today's spread because they were credited before it was recorded`}
          .
        </p>
      </div>
    </Card>
  )
}

function BreakdownTable({
  title,
  description,
  rows,
  name,
  total,
}: {
  title: string
  description: string
  rows: ProfitRow[]
  name: (r: ProfitRow) => React.ReactNode
  total?: ProfitTotals
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} description={description} />
      {rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">
          No orders in these days.
        </p>
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {[
                  "Name",
                  "Orders",
                  "Sales",
                  "Refunds",
                  "Cost",
                  "Profit",
                  "Margin",
                ].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={cn(
                      "px-4 py-2.5 font-medium",
                      i === 0 ? "text-left" : "text-right"
                    )}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r, i) => (
                <Row key={i} name={name(r)} r={r} />
              ))}
            </tbody>
            {total && (
              <tfoot className="border-t-2 font-semibold">
                <Row name="Total" r={total} />
              </tfoot>
            )}
          </table>
        </div>
      )}
    </Card>
  )
}

function Row({ name, r }: { name: React.ReactNode; r: ProfitTotals }) {
  const profit = amt(r.profit)
  return (
    <tr className="hover:bg-muted/40">
      <td className="px-4 py-3">{name}</td>
      <td className="px-4 py-3 text-right tabular-nums">{num(r.orders)}</td>
      <td className="px-4 py-3 text-right tabular-nums">
        {usd(amt(r.sales))}
        <ApproxLocal
          usd={amt(r.sales)}
          className="block text-[11px] text-muted-foreground"
        />
      </td>
      <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
        {usd(amt(r.refunds))}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {usd(amt(r.cost))}
        <ApproxLocal
          usd={amt(r.cost)}
          className="block text-[11px] text-muted-foreground"
        />
      </td>
      <td
        className={cn(
          "px-4 py-3 text-right tabular-nums",
          profit < 0 && "text-destructive"
        )}
      >
        {usd(profit)}
        <ApproxLocal
          usd={profit}
          className="block text-[11px] text-muted-foreground"
        />
      </td>
      <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
        {r.margin_pct === null ? "—" : `${r.margin_pct}%`}
      </td>
    </tr>
  )
}
