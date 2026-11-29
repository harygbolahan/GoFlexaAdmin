import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Activity, Eye, Loader2, LogIn, RotateCw, UserPlus } from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { Button } from "@/components/ui/button"
import { DataTable, usePerPage, type Column } from "@/components/ui/data-table"
import {
  Badge,
  Card,
  CardHeader,
  Input,
  Segmented,
  Select,
} from "@/components/ui/kit"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { errorMessage, type Page, type PageMeta } from "@/lib/api/client"
import { loadPublicConfig } from "@/lib/api/config"
import {
  getTrafficReport,
  listSignIns,
  listSignUps,
  type SignIn,
  type SignUp,
  type TrafficDay,
  type TrafficReport,
} from "@/lib/api/reports"
import { presetRange, RANGE_PRESETS } from "@/lib/date-range"
import { calendarDay, dateTimeIn, num, todayIn } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const PRESETS = [
  ...RANGE_PRESETS,
  { value: "day", label: "Pick a day" },
  { value: "custom", label: "Pick dates" },
]

const SOURCE_LABELS: Record<string, string> = {
  direct: "Direct",
  x: "X (Twitter)",
  whatsapp: "WhatsApp",
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  telegram: "Telegram",
  other: "Other websites",
  unrecorded: "Not recorded",
}
const sourceLabel = (key: string) => SOURCE_LABELS[key] ?? key

/** A count that may not exist for these days. */
const count = (n: number | null) => (n === null ? "—" : num(n))

/** "2026-11-22" -> "Nov 22". */
const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })

/**
 * Visitors, new users, logins and active customers for any days, what the new
 * users went on to do, and where visitors came from. Admins only. Days run
 * midnight to midnight in the business time zone.
 */
export function TrafficPage() {
  usePageTitle("Users & visitors")
  const [params, setParams] = useSearchParams()
  const preset = params.get("range") ?? "7d"
  const pickedFrom = params.get("from")
  const pickedTo = params.get("to")

  const [data, setData] = React.useState<TrafficReport | null>(null)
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
        const day = pickedFrom || today
        const [from, to] =
          presetRange(preset, today) ??
          (preset === "day" ? [day, day] : [day, pickedTo || today])
        return getTrafficReport(from, to, ctrl.signal)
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

  // A day picked from the table further down is shown from the top.
  React.useEffect(() => {
    if (preset === "day") window.scrollTo({ top: 0, behavior: "smooth" })
  }, [preset, pickedFrom])

  // What the date boxes show: the picked days, else the ones on screen.
  const from = pickedFrom || data?.from || ""
  const to = pickedTo || data?.to || ""

  const show = (range: string, days: { from?: string; to?: string } = {}) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set("range", range)
        next.delete("from")
        next.delete("to")
        if (days.from) next.set("from", days.from)
        if (days.to) next.set("to", days.to)
        return next
      },
      { replace: true }
    )

  const setRange = (value: string) => {
    if (value === "custom") show(value, { from, to })
    // "Pick a day" starts from the last day on screen.
    else if (value === "day") show(value, { from: data?.to })
    else show(value)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & visitors"
        description={`Who visited, signed up and signed in. Staff aren't counted.${data ? ` Days run midnight to midnight, ${data.timezone} time.` : ""}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Date range"
              value={preset}
              onChange={(e) => setRange(e.target.value)}
              className="w-40"
            >
              {PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
            {preset === "day" && (
              <Input
                type="date"
                aria-label="Day"
                value={from}
                onChange={(e) =>
                  e.target.value && show("day", { from: e.target.value })
                }
                className="w-40"
              />
            )}
            {preset === "custom" && (
              <>
                <Input
                  type="date"
                  aria-label="From"
                  value={from}
                  max={to}
                  onChange={(e) =>
                    e.target.value &&
                    show("custom", { from: e.target.value, to })
                  }
                  className="w-40"
                />
                <Input
                  type="date"
                  aria-label="To"
                  value={to}
                  min={from}
                  onChange={(e) =>
                    e.target.value &&
                    show("custom", { from, to: e.target.value })
                  }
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
          </div>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load the report">
          {error}
        </Notice>
      )}

      {!data ? (
        !error && <StatCards items={null} />
      ) : (
        <div
          className={cn(
            "space-y-6 transition-opacity",
            loading && "opacity-60"
          )}
        >
          <p className="font-heading text-base font-semibold">
            {data.from === data.to
              ? calendarDay(data.from)
              : `${calendarDay(data.from)} to ${calendarDay(data.to)}`}
          </p>

          <CountingNotice report={data} />

          <StatCards items={cards(data)} />

          {data.days > 1 && <DailyChart series={data.series} />}

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <NewUsers analysis={data.analysis} />
            <Sources sources={data.sources} />
          </div>

          {data.days > 1 && <DailyTable series={data.series} />}

          <People
            key={`${data.from}:${data.to}`}
            from={data.from}
            to={data.to}
            timezone={data.timezone}
            refresh={tick}
          />
        </div>
      )}
    </div>
  )
}

/** Why some numbers are missing: counting began after these days did. */
function CountingNotice({ report }: { report: TrafficReport }) {
  const since = report.counting_since
  if (since !== null && report.from >= since) return null
  return (
    <Notice
      title={
        since === null
          ? "Nothing has been counted yet"
          : `Counted since ${calendarDay(since)}`
      }
    >
      Visitors, logins and active users are recorded from the day the updated
      site goes live; earlier days show a dash. New users are known for all
      days.
    </Notice>
  )
}

function cards(report: TrafficReport): StatCardItem[] {
  const t = report.totals
  const missing =
    report.counting_since === null
      ? "Nothing counted yet"
      : "Not counted these days"

  return [
    {
      label: "Visitors",
      value: count(t.visitors),
      note:
        t.visitors === null
          ? missing
          : t.signup_rate_pct === null
            ? "Browsers on the website"
            : `${t.signup_rate_pct}% signed up`,
      icon: Eye,
    },
    {
      label: "New users",
      value: num(t.new_users),
      note:
        t.imported_users > 0
          ? `+${num(t.imported_users)} from the old site`
          : "Signed up on this site",
      icon: UserPlus,
    },
    {
      label: "Logins",
      value: count(t.logins),
      note:
        t.people_signed_in === null
          ? missing
          : `By ${num(t.people_signed_in)} ${t.people_signed_in === 1 ? "person" : "people"}`,
      icon: LogIn,
    },
    {
      label: "Active users",
      value: count(t.active_users),
      note: t.active_users === null ? missing : "Signed-in customers",
      icon: Activity,
    },
  ]
}

/* ------------------------------ Daily chart -------------------------------- */

type Metric = "visitors" | "new_users" | "logins" | "active_users"

const METRICS: { value: Metric; label: string }[] = [
  { value: "visitors", label: "Visitors" },
  { value: "new_users", label: "New users" },
  { value: "logins", label: "Logins" },
  { value: "active_users", label: "Active users" },
]

const H = 240
const PAD = { top: 12, right: 20, bottom: 26, left: 44 }
/** Room a "Nov 22" label needs. */
const LABEL_W = 52

/** The measured width of an element, so a drawing can use real pixels. */
function useWidth() {
  const [width, setWidth] = React.useState(0)
  const ref = React.useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width)
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** Whole-number gridlines from 0 to at least `max`, about four steps. */
function countTicks(max: number): number[] {
  const rough = Math.max(1, max / 4)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step =
    [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? power * 10
  const top = Math.max(1, Math.ceil(max / step)) * step
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
}

/** A bar with rounded top corners, standing on the baseline. */
function barPath(x: number, y: number, width: number, height: number) {
  const r = Math.min(4, width / 2, height)
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`
}

/** One number per day, one measure at a time so each has its own scale. */
function DailyChart({ series }: { series: TrafficDay[] }) {
  const [metric, setMetric] = React.useState<Metric>("visitors")
  const [hover, setHover] = React.useState<number | null>(null)
  const label = METRICS.find((m) => m.value === metric)!.label
  const [frame, W] = useWidth()
  const counted = series.some((d) => d[metric] !== null)

  const ticks = countTicks(Math.max(...series.map((d) => d[metric] ?? 0)))
  const max = ticks[ticks.length - 1]
  const innerW = Math.max(1, W - PAD.left - PAD.right)
  const innerH = H - PAD.top - PAD.bottom
  const band = innerW / series.length
  const barW = Math.min(28, Math.max(1, band - (band > 6 ? 2 : 0.4)))
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH
  const labelEvery = Math.max(1, Math.ceil(LABEL_W / band))
  // The range can shrink while the pointer rests on a later day.
  const point = hover === null ? undefined : series[hover]

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const vx = e.clientX - e.currentTarget.getBoundingClientRect().left
    const i = Math.floor((vx - PAD.left) / band)
    setHover(Math.min(series.length - 1, Math.max(0, i)))
  }

  return (
    <Card>
      <CardHeader
        title="Day by day"
        description={`${label} each day`}
        action={
          <div className="max-w-full overflow-x-auto">
            <Segmented
              label="What the chart shows"
              value={metric}
              onChange={setMetric}
              options={METRICS}
            />
          </div>
        }
      />
      <div className="px-3 pb-4 sm:px-5">
        <div ref={frame} className="relative" style={{ minHeight: H }}>
          {!counted ? (
            <p
              className="flex items-center justify-center text-sm text-muted-foreground"
              style={{ height: H }}
            >
              Not counted on these days.
            </p>
          ) : (
            W > 0 && (
              <svg
                width={W}
                height={H}
                className="block touch-pan-y"
                role="img"
                aria-label={`${label} per day. The table below has the figures.`}
                onPointerMove={onMove}
                onPointerDown={onMove}
                onPointerLeave={() => setHover(null)}
              >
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
                      {num(t)}
                    </text>
                  </g>
                ))}

                {series.map((d, i) => {
                  const value = d[metric] ?? 0
                  const left = PAD.left + i * band + (band - barW) / 2
                  return (
                    <g key={d.date}>
                      {value > 0 && (
                        <path
                          d={barPath(left, y(value), barW, y(0) - y(value))}
                          fill="var(--chart-1)"
                          opacity={point && hover !== i ? 0.55 : 1}
                        />
                      )}
                      {/* Counted back from the last day, so it is always labelled. */}
                      {(series.length - 1 - i) % labelEvery === 0 && (
                        <text
                          x={left + barW / 2}
                          y={H - 8}
                          textAnchor="middle"
                          fontSize="11"
                          fill="var(--muted-foreground)"
                        >
                          {shortDay(d.date)}
                        </text>
                      )}
                    </g>
                  )
                })}
              </svg>
            )
          )}

          {counted && hover !== null && point && (
            <div
              className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-lg border bg-popover px-3 py-2 text-xs whitespace-nowrap shadow-lg"
              style={{
                left: Math.min(
                  W - 70,
                  Math.max(70, PAD.left + (hover + 0.5) * band)
                ),
              }}
            >
              <p className="font-semibold">{shortDay(point.date)}</p>
              <p className="text-muted-foreground">
                {point[metric] === null
                  ? "Not counted"
                  : `${label}: ${num(point[metric])}`}
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------ New users ---------------------------------- */

function NewUsers({ analysis }: { analysis: TrafficReport["analysis"] }) {
  const total = analysis.new_users
  const steps: [string, number][] = [
    ["Verified their email", analysis.verified],
    ["Funded their wallet", analysis.funded],
    ["Placed an order", analysis.ordered],
    ["Came through a referral", analysis.referred],
  ]

  return (
    <Card>
      <CardHeader
        title="What new users did"
        description={
          total === 0
            ? "Nobody signed up on this site in these days."
            : `Of the ${num(total)} who signed up on this site in these days, up to now.`
        }
      />
      {total > 0 && (
        <ul className="space-y-4 px-5 pb-5">
          {steps.map(([label, value]) => {
            const share = (value / total) * 100
            return (
              <li key={label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>{label}</span>
                  <span className="tabular-nums">
                    <span className="font-medium">{num(value)}</span>
                    <span className="ml-2 inline-block w-10 text-right text-xs text-muted-foreground">
                      {Math.round(share)}%
                    </span>
                  </span>
                </div>
                <Meter share={share} />
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function Meter({ share }: { share: number }) {
  return (
    <div
      className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
      aria-hidden
    >
      <div
        className="h-full rounded-full bg-chart-1"
        style={{ width: `${share}%` }}
      />
    </div>
  )
}

/* -------------------------------- Sources ---------------------------------- */

function Sources({ sources }: { sources: TrafficReport["sources"] }) {
  const visits = sources.reduce((sum, s) => sum + s.visits, 0)

  return (
    <Card>
      <CardHeader
        title="Where visitors came from"
        description="Visits count each browser once a day."
      />
      {sources.length === 0 ? (
        <p className="px-5 pb-4 text-sm text-muted-foreground">
          No visits or sign-ups in these days.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-2 text-left font-medium">
                Source
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Visits
              </th>
              <th
                scope="col"
                className="px-5 py-2 text-right font-medium whitespace-nowrap"
              >
                Sign-ups
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sources.map((s) => (
              <tr key={s.source}>
                <td className="w-full px-5 py-2.5">
                  {sourceLabel(s.source)}
                  {s.source !== "unrecorded" && (
                    <Meter share={visits ? (s.visits / visits) * 100 : 0} />
                  )}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {s.source === "unrecorded" ? "—" : num(s.visits)}
                </td>
                <td className="px-5 py-2.5 text-right tabular-nums">
                  {num(s.sign_ups)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">
        WhatsApp and many other apps don't say where a visitor came from, so
        they count as Direct. Add{" "}
        <code className="rounded bg-muted px-1 whitespace-nowrap">
          ?utm_source=whatsapp
        </code>{" "}
        (or x, instagram, telegram…) to the links you share.
      </p>
    </Card>
  )
}

/* ------------------------------ Daily table -------------------------------- */

const dayHref = (date: string) => `/reports/users?range=day&from=${date}`

function DailyTable({ series }: { series: TrafficDay[] }) {
  const imported = series.some((d) => d.imported_users > 0)

  const figure = (
    id: string,
    header: string,
    value: (d: TrafficDay) => number | null
  ): Column<TrafficDay> => ({
    id,
    header,
    align: "right",
    sortValue: (d) => value(d) ?? -1,
    cell: (d) => <span className="tabular-nums">{count(value(d))}</span>,
  })

  const columns: Column<TrafficDay>[] = [
    {
      id: "date",
      header: "Day",
      sortValue: (d) => d.date,
      cell: (d) => (
        <Link
          to={dayHref(d.date)}
          className="font-medium whitespace-nowrap hover:text-primary hover:underline"
        >
          {calendarDay(d.date)}
        </Link>
      ),
    },
    figure("visitors", "Visitors", (d) => d.visitors),
    figure("new_users", "New users", (d) => d.new_users),
    ...(imported
      ? [figure("imported", "Old site", (d) => d.imported_users)]
      : []),
    figure("logins", "Logins", (d) => d.logins),
    figure("active", "Active users", (d) => d.active_users),
    {
      id: "rate",
      header: "Signed up",
      align: "right",
      sortValue: (d) => Number(d.signup_rate_pct ?? -1),
      cell: (d) => (
        <span className="text-muted-foreground tabular-nums">
          {d.signup_rate_pct === null ? "—" : `${d.signup_rate_pct}%`}
        </span>
      ),
    },
  ]

  return (
    <DataTable
      rows={series}
      columns={columns}
      getKey={(d) => d.date}
      initialSort={{ id: "date", dir: "desc" }}
      rowHref={(d) => dayHref(d.date)}
      mobileCard={(d) => <DayCard day={d} />}
      caption="Day by day"
      toolbar={
        <p className="text-sm">
          <span className="font-heading font-semibold">Every day</span>
          <span className="ml-2 text-muted-foreground">
            Click one to see who signed up and signed in. "Signed up" is the
            share of that day's visitors.
          </span>
        </p>
      }
    />
  )
}

/** A day on a phone. */
function DayCard({ day }: { day: TrafficDay }) {
  const figures: [string, string][] = [
    ["Visitors", count(day.visitors)],
    ["New users", num(day.new_users)],
    ["Logins", count(day.logins)],
    ["Active", count(day.active_users)],
  ]

  return (
    <Link to={dayHref(day.date)} className="block space-y-2">
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{calendarDay(day.date)}</span>
        {day.imported_users > 0 && (
          <span className="text-xs text-muted-foreground">
            +{num(day.imported_users)} from the old site
          </span>
        )}
      </p>
      <dl className="grid grid-cols-4 gap-2">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </Link>
  )
}

/* --------------------------------- People ---------------------------------- */

type Tab = "sign_ups" | "logins"

interface ListProps {
  from: string
  to: string
  timezone: string
  refresh: number
}

/** The accounts behind the new users and logins of these days. */
function People(props: ListProps) {
  const [tab, setTab] = React.useState<Tab>("sign_ups")

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-base font-semibold">
          {tab === "sign_ups" ? "Who signed up" : "Who signed in"}
        </h2>
        <Segmented
          label="Which people"
          value={tab}
          onChange={setTab}
          options={[
            { value: "sign_ups", label: "Sign-ups" },
            { value: "logins", label: "Logins" },
          ]}
        />
      </div>
      {tab === "sign_ups" ? <SignUps {...props} /> : <SignIns {...props} />}
    </section>
  )
}

/** One server-paged list over the chosen days. */
function useDaysList<T>(
  load: (
    query: { from: string; to: string; page: number; per_page: number },
    signal: AbortSignal
  ) => Promise<Page<T>>,
  { from, to, refresh }: ListProps
) {
  const [page, setPage] = React.useState(1)
  const [perPage, setPerPage] = usePerPage()
  const [rows, setRows] = React.useState<T[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const key = `${page}:${perPage}:${refresh}`
  const [settled, setSettled] = React.useState<string | null>(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    load({ from, to, page, per_page: perPage }, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load the list."))
      })
      .finally(
        () =>
          !ctrl.signal.aborted && setSettled(`${page}:${perPage}:${refresh}`)
      )
    return () => ctrl.abort()
  }, [load, from, to, page, perPage, refresh])

  return {
    rows,
    error,
    server: {
      page,
      lastPage: meta?.last_page ?? 1,
      total: meta?.total ?? 0,
      perPage,
      onPageChange: setPage,
      onPerPageChange: (n: number) => {
        setPerPage(n)
        setPage(1)
      },
      loading: settled !== key,
    },
  }
}

function CameFrom({ user }: { user: SignUp }) {
  if (user.imported) return <Badge tone="info">Old site</Badge>
  return user.source ? (
    sourceLabel(user.source)
  ) : (
    <span className="text-muted-foreground">Not recorded</span>
  )
}

function SinceThen({ user }: { user: SignUp }) {
  const done = [
    user.verified && "Verified",
    user.funded && "Funded",
    user.ordered && "Ordered",
    user.referred && "Referred",
  ].filter((label) => label !== false)

  return done.length === 0 ? (
    <span className="text-muted-foreground">Nothing yet</span>
  ) : (
    <span className="flex flex-wrap gap-1.5">
      {done.map((label) => (
        <Badge key={label}>{label}</Badge>
      ))}
    </span>
  )
}

function SignUps(props: ListProps) {
  const list = useDaysList<SignUp>(listSignUps, props)

  const columns: Column<SignUp>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: (u) => <CustomerCell user={u} userId={u.id} />,
    },
    {
      id: "time",
      header: "Signed up",
      cell: (u) => (
        <span className="whitespace-nowrap">
          {dateTimeIn(u.created_at, props.timezone)}
        </span>
      ),
    },
    {
      id: "source",
      header: "Came from",
      cell: (u) => <CameFrom user={u} />,
    },
    {
      id: "done",
      header: "Since then",
      cell: (u) => <SinceThen user={u} />,
    },
  ]

  return (
    <>
      {list.error && <Notice tone="danger">{list.error}</Notice>}
      <DataTable
        rows={list.rows}
        columns={columns}
        getKey={(u) => u.id}
        server={list.server}
        rowHref={(u) => `/users/${u.id}`}
        caption="Sign-ups"
        mobileCard={(u) => (
          <div className="space-y-2">
            <CustomerCell user={u} userId={u.id} />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
              <span className="text-muted-foreground">
                {dateTimeIn(u.created_at, props.timezone)}
              </span>
              <CameFrom user={u} />
              <SinceThen user={u} />
            </div>
          </div>
        )}
        empty={{ title: "Nobody signed up in these days" }}
      />
    </>
  )
}

function SignIns(props: ListProps) {
  const list = useDaysList<SignIn>(listSignIns, props)

  const columns: Column<SignIn>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: (u) => <CustomerCell user={u} userId={u.id} />,
    },
    {
      id: "logins",
      header: "Logins",
      align: "right",
      cell: (u) => <span className="tabular-nums">{num(u.logins)}</span>,
    },
    {
      id: "last",
      header: "Last signed in",
      align: "right",
      cell: (u) => (
        <span className="whitespace-nowrap">
          {dateTimeIn(u.last_login_at, props.timezone)}
        </span>
      ),
    },
  ]

  return (
    <>
      {list.error && <Notice tone="danger">{list.error}</Notice>}
      <DataTable
        rows={list.rows}
        columns={columns}
        getKey={(u) => u.id}
        server={list.server}
        rowHref={(u) => `/users/${u.id}`}
        minWidth={520}
        caption="Logins"
        mobileCard={(u) => (
          <div className="space-y-2">
            <CustomerCell user={u} userId={u.id} />
            <p className="text-sm text-muted-foreground">
              {num(u.logins)} {u.logins === 1 ? "login" : "logins"} · last{" "}
              {dateTimeIn(u.last_login_at, props.timezone)}
            </p>
          </div>
        )}
        empty={{
          title: "No logins in these days",
          description:
            "People stay signed in for a while, so some use the site without logging in again.",
        }}
      />
    </>
  )
}
