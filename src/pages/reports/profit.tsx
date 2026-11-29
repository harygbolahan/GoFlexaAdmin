import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  Download,
  Loader2,
  PiggyBank,
  Receipt,
  RotateCw,
  Truck,
} from "lucide-react"
import { ApproxLocal } from "@/components/approx-local"
import { Button } from "@/components/ui/button"
import { DataTable, usePerPage, type Column } from "@/components/ui/data-table"
import { Card, CardHeader, Input, Select } from "@/components/ui/kit"
import { Notice, PageHeader } from "@/components/ui/page"
import { verticalLabel, type Vertical } from "@/data/common"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import { loadPublicConfig } from "@/lib/api/config"
import type { ApiMoney, SeriesPoint } from "@/lib/api/dashboard"
import {
  getProfitMonths,
  getProfitReport,
  listProfitOrders,
  type ProfitMonth,
  type ProfitOrder,
  type ProfitReport,
  type ProfitRow,
  type ProfitTotals,
} from "@/lib/api/reports"
import { downloadCsv } from "@/lib/csv"
import { calendarDay, dateTimeIn, money, num, todayIn, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { TrendChart } from "@/pages/dashboard"

/** Plain calendar arithmetic on "YYYY-MM-DD"; no time zone involved. */
function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** A preset, or one month as "m:YYYY-MM". */
type Preset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "month"
  | "last_month"
  | "custom"
  | `m:${string}`

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Pick dates" },
]

/** "2026-09" -> "September 2026". */
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })

/** A month's first and last day, the last no later than today. */
function monthRange(month: string, today: string): [string, string] {
  const first = `${month}-01`
  const next = new Date(`${first}T00:00:00Z`)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const last = addDays(next.toISOString().slice(0, 10), -1)
  return [first, last > today && first <= today ? today : last]
}

/** The days a preset covers, counted from today; null for picked dates. */
function presetRange(preset: Preset, today: string): [string, string] | null {
  const firstOfMonth = `${today.slice(0, 8)}01`
  if (/^m:\d{4}-(0[1-9]|1[0-2])$/.test(preset)) {
    return monthRange(preset.slice(2), today)
  }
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
 * any days, split by service and supplier, against the days just before, and
 * month by month. The old site's sales are included once imported. Admins
 * only. Days run midnight to midnight in the business time zone.
 */
export function ProfitPage() {
  usePageTitle("Profit analysis")
  const [params, setParams] = useSearchParams()
  const preset = (params.get("range") ?? "today") as Preset
  const custom = preset === "custom"
  const pickedFrom = params.get("from")
  const pickedTo = params.get("to")

  const [data, setData] = React.useState<ProfitReport | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const key = `${preset}:${pickedFrom}:${pickedTo}:${tick}`
  const [settled, setSettled] = React.useState<string | null>(null)
  const loading = settled !== key

  React.useEffect(() => {
    const ctrl = new AbortController()
    // "Today" depends on the business time zone, so that comes first. It is
    // worked out on every load, so Refresh moves on after midnight.
    loadPublicConfig()
      .then((config) => {
        const today = todayIn(config.business?.timezone ?? "UTC")
        const [from, to] = presetRange(preset, today) ?? [
          pickedFrom ?? today,
          pickedTo ?? today,
        ]
        return getProfitReport(from, to, ctrl.signal)
      })
      .then((r) => {
        setData(r)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load the report."))
      })
      .finally(
        () =>
          !ctrl.signal.aborted &&
          setSettled(`${preset}:${pickedFrom}:${pickedTo}:${tick}`)
      )
    return () => ctrl.abort()
  }, [preset, pickedFrom, pickedTo, tick])

  // Every month so far, for the month picker and the table.
  const [months, setMonths] = React.useState<ProfitMonth[]>([])
  React.useEffect(() => {
    const ctrl = new AbortController()
    getProfitMonths(ctrl.signal)
      .then((r) => setMonths(r.months))
      // The report itself still works without them.
      .catch(() => undefined)
    return () => ctrl.abort()
  }, [tick])

  // What the date boxes show: the picked days, else the ones on screen.
  const from = pickedFrom ?? data?.from ?? ""
  const to = pickedTo ?? data?.to ?? ""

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
        description="What came in, what suppliers cost and what was left, for any days. Orders count on the day they were placed."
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
              {months.length > 0 && (
                <optgroup label="A month">
                  {months.map((m) => (
                    <option key={m.month} value={`m:${m.month}`}>
                      {monthLabel(m.month)}
                    </option>
                  ))}
                </optgroup>
              )}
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
          <Period report={data} />

          {data.old && (
            <Notice title="Includes the old site">
              {num(data.old.orders)} order{data.old.orders === 1 ? "" : "s"} and{" "}
              {num(data.old.deposits)} deposit
              {data.old.deposits === 1 ? "" : "s"} here are from the old site.
              Their naira is as recorded there; dollars are at ₦
              {num(Number(data.old.ngn_per_usd))} per $1. The FX spread covers
              this site's deposits only.
            </Notice>
          )}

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
                  {r.provider_id === null ? "Old site" : r.slug} ·{" "}
                  {serviceLabel(r.vertical ?? "")}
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
                  {r.old
                    ? `Old site · ${serviceLabel(r.vertical ?? "")}`
                    : r.service_key}
                </span>
              </span>
            )}
          />
          <MonthTable
            months={months}
            onPick={(month) => setRange(`m:${month}`)}
          />
          <CountedOrders
            key={`${data.from}:${data.to}`}
            from={data.from}
            to={data.to}
            timezone={data.timezone ?? "UTC"}
            refresh={tick}
          />
        </div>
      )}
    </div>
  )
}

/** Exactly which hours the figures cover, and what they are compared with. */
function Period({ report }: { report: ProfitReport }) {
  const timezone = report.timezone ?? "UTC"
  const today = todayIn(timezone)
  const running = report.to >= today
  const oneDay = report.from === report.to
  const end = running
    ? "now"
    : oneDay
      ? "11:59 PM"
      : `${calendarDay(report.to)}, 11:59 PM`
  const previous = report.previous

  return (
    <Card className="flex items-start gap-3 p-4 sm:px-5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <CalendarDays className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {oneDay && report.from === today && "Today, "}
          {calendarDay(report.from)}, 12:00 AM to {end}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {timezone} time. Compared with{" "}
          {previous.from === previous.to
            ? `the whole of ${calendarDay(previous.from)}`
            : `${calendarDay(previous.from)} to ${calendarDay(previous.to)}, the ${report.days} days before`}
          .
        </p>
      </div>
    </Card>
  )
}

/** The orders behind the totals, so each figure can be traced to a time. */
function CountedOrders({
  from,
  to,
  timezone,
  refresh,
}: {
  from: string
  to: string
  timezone: string
  refresh: number
}) {
  const [page, setPage] = React.useState(1)
  const [perPage, setPerPage] = usePerPage()
  const [rows, setRows] = React.useState<ProfitOrder[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const key = `${page}:${perPage}:${refresh}`
  const [settled, setSettled] = React.useState<string | null>(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listProfitOrders({ from, to, page, per_page: perPage }, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load the orders."))
      })
      .finally(
        () =>
          !ctrl.signal.aborted && setSettled(`${page}:${perPage}:${refresh}`)
      )
    return () => ctrl.abort()
  }, [from, to, page, perPage, refresh])

  const columns: Column<ProfitOrder>[] = [
    {
      id: "time",
      header: "Placed",
      cell: (o) => (
        <span className="whitespace-nowrap">
          {dateTimeIn(o.created_at, timezone)}
        </span>
      ),
    },
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div className="max-w-72 min-w-0">
          {o.old ? (
            <p className="truncate font-medium">{o.description}</p>
          ) : (
            <Link
              to={`/orders/${o.uuid}`}
              className="block truncate font-medium hover:text-primary"
            >
              {o.description}
            </Link>
          )}
          <p className="truncate text-xs text-muted-foreground">
            {o.old && "Old site · "}
            {serviceLabel(o.service)} · {o.supplier.label}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (o) =>
        o.user ? (
          <Link to={`/users/${o.user.id}`} className="hover:text-primary">
            @{o.user.username}
          </Link>
        ) : o.old ? (
          <span className="text-muted-foreground">
            {o.username ? `${o.username} (not imported)` : "Not imported"}
          </span>
        ) : (
          <span className="text-muted-foreground">Deleted account</span>
        ),
    },
    {
      id: "sales",
      header: "Sales",
      align: "right",
      cell: (o) => (
        <span className="tabular-nums">
          {usd(amt(o.sales))}
          <OldNaira order={o} field="sales" />
          {amt(o.refunds) > 0 && (
            <span className="block text-[11px] text-muted-foreground">
              {usd(amt(o.refunds))} refunded
            </span>
          )}
        </span>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      cell: (o) => (
        <span className="tabular-nums">
          {usd(amt(o.cost))}
          <OldNaira order={o} field="cost" />
        </span>
      ),
    },
    {
      id: "profit",
      header: "Profit",
      align: "right",
      cell: (o) => (
        <span
          className={cn(
            "tabular-nums",
            amt(o.profit) < 0 && "text-destructive"
          )}
        >
          {usd(amt(o.profit))}
          <OldNaira order={o} field="profit" />
        </span>
      ),
    },
  ]

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-heading text-base font-semibold">Orders counted</h2>
        <p className="text-xs text-muted-foreground">
          Every completed order in these days, newest first. Times are{" "}
          {timezone} time.
        </p>
      </div>
      {error && (
        <Notice tone="danger" title="Couldn't load the orders">
          {error}
        </Notice>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(o) => o.uuid}
        rowHref={(o) => (o.old ? undefined : `/orders/${o.uuid}`)}
        caption="Orders counted"
        empty={{ title: "No orders in these days" }}
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          onPageChange: setPage,
          onPerPageChange: (n) => {
            setPerPage(n)
            setPage(1)
          },
          loading: settled !== key,
        }}
      />
    </section>
  )
}

/** The recorded naira under an old order's dollars. */
function OldNaira({
  order,
  field,
}: {
  order: ProfitOrder
  field: "sales" | "cost" | "profit"
}) {
  const local = order.local?.[field]
  if (!local) return null
  return (
    <ApproxLocal
      usd={0}
      local={local}
      className="block text-[11px] text-muted-foreground"
    />
  )
}

/** Every month side by side; a month's name opens its report above. */
function MonthTable({
  months,
  onPick,
}: {
  months: ProfitMonth[]
  onPick: (month: string) => void
}) {
  if (months.length === 0) return null
  const money =
    (usdAmount: ApiMoney | undefined, m: ProfitMonth) =>
    (field: "sales" | "cost" | "profit" | "funding") => (
      <td
        className={cn(
          "px-4 py-3 text-right tabular-nums",
          amt(usdAmount) < 0 && "text-destructive"
        )}
      >
        {usd(amt(usdAmount))}
        <ApproxLocal
          usd={amt(usdAmount)}
          local={m.local?.[field]}
          className="block text-[11px] text-muted-foreground"
        />
      </td>
    )
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Month by month"
        description="Every month so far. Choose one to see its details above."
      />
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {[
                "Month",
                "Orders",
                "Sales",
                "Cost",
                "Profit",
                "Margin",
                "Funding",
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
            {months.map((m) => (
              <tr key={m.month} className="hover:bg-muted/40">
                <td className="px-4 py-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      onPick(m.month)
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {monthLabel(m.month)}
                  </button>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {num(m.orders)}
                </td>
                {money(m.sales, m)("sales")}
                {money(m.cost, m)("cost")}
                {money(m.profit, m)("profit")}
                <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                  {m.margin_pct === null ? "—" : `${m.margin_pct}%`}
                </td>
                {money(m.funding, m)("funding")}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Totals({ report }: { report: ProfitReport }) {
  const t = report.totals
  const p = report.previous.totals
  const cards = [
    {
      label: "Funding",
      icon: Banknote,
      local: t.local?.funding,
      value: amt(t.funding),
      previous: amt(p.funding),
      note: `${num(t.deposits ?? 0)} deposit${t.deposits === 1 ? "" : "s"} credited`,
      link: "/deposits?status=paid",
    },
    {
      label: "Sales",
      icon: Receipt,
      local: t.local?.revenue,
      value: amt(t.revenue),
      previous: amt(p.revenue),
      note: `${num(t.orders)} orders · ${usd(amt(t.refunds))} refunded`,
      link: "/orders",
    },
    {
      label: "Supplier cost",
      icon: Truck,
      local: t.local?.cost,
      value: amt(t.cost),
      previous: amt(p.cost),
      note: "What we paid suppliers",
    },
    {
      label: "Net profit",
      icon: PiggyBank,
      local: t.local?.profit,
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
                local={c.local}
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
        {report.old
          ? "Naira marked ≈ is partly approximate: this site's sales are at today's market rate, without the spread."
          : "Naira figures are approximate: today's market rate, without the spread."}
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
  description?: string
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
          local={r.local?.sales}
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
          local={r.local?.cost}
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
          local={r.local?.profit}
          className="block text-[11px] text-muted-foreground"
        />
      </td>
      <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
        {r.margin_pct === null ? "—" : `${r.margin_pct}%`}
      </td>
    </tr>
  )
}
