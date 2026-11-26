import * as React from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  Banknote,
  Clock,
  ExternalLink,
  Eye,
  Loader2,
  RefreshCw,
  TrendingUp,
  X,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { CustomerCell } from "@/components/customer-cell"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, Input, Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import {
  CopyButton,
  DetailList,
  JsonBlock,
  Mono,
  Notice,
  PageHeader,
  SectionCard,
  SubNav,
} from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { humanize } from "@/data/common"
import { ApiError, errorMessage, type PageMeta } from "@/lib/api/client"
import {
  DEPOSIT_STATUS_GROUPS,
  DEPOSIT_STATUSES,
  depositNumber,
  GATEWAYS,
  gatewayLabel,
  getDeposit,
  getDepositStats,
  HOLD_REASONS,
  listDeposits,
  reverifyDeposit,
  reverifyBlockedBy,
  type AdminDeposit,
  type DepositFilters,
  type DepositSort,
  type DepositStats,
  type Gateway,
  type PaymentEvent,
} from "@/lib/api/finance"
import { NotFoundPage } from "@/pages/errors"
import { dateTime, fullDateTime, money, num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const POLL_MS = 20_000

const SORTS: { value: DepositSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount_high", label: "Highest amount" },
  { value: "amount_low", label: "Lowest amount" },
]

const fmt = (m: { amount: string; currency: string } | null | undefined) =>
  m ? money(Number(m.amount), m.currency) : "—"

const statusQuery = (key: string): string | undefined => {
  if (key === "all") return undefined
  const group = DEPOSIT_STATUS_GROUPS.find((g) => g.key === key)
  return group ? group.statuses.join(",") : key
}

/** "Nov 22, 2026, 3:04 PM". */
const dateTimeWithYear = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

/** Deposits and (admins) the webhook log are sibling pages. */
export function DepositsNav() {
  const { isAdmin } = useAuth()
  if (!isAdmin) return null
  return (
    <SubNav
      items={[
        { to: "/deposits", label: "Deposits", end: true },
        { to: "/deposits/webhooks", label: "Unmatched webhooks" },
      ]}
    />
  )
}

/* ---------------------------------- Stats --------------------------------- */

function DepositStatCards() {
  const { isAdmin } = useAuth()
  const [stats, setStats] = React.useState<DepositStats | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    if (!isAdmin) return
    const ctrl = new AbortController()
    getDepositStats(ctrl.signal)
      .then(setStats)
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [isAdmin])

  if (!isAdmin || failed) return null

  const items: StatCardItem[] | null = stats && [
    {
      label: "Credited, 7 days",
      value: fmt(stats.last_7_days.credited),
      usd: Number(stats.last_7_days.credited.amount),
      note: `${num(stats.last_7_days.count)} deposit${stats.last_7_days.count === 1 ? "" : "s"}`,
      icon: Banknote,
    },
    {
      label: "Credited, 30 days",
      value: fmt(stats.last_30_days.credited),
      usd: Number(stats.last_30_days.credited.amount),
      note: `${fmt(stats.last_30_days.fees)} in fees`,
      icon: TrendingUp,
    },
    {
      label: "Waiting for payment",
      value: num(stats.pending),
      note: "pending checkouts",
      icon: Clock,
    },
    {
      label: "Needs attention",
      value: num(stats.needs_review + stats.underpaid_held),
      note: `${num(stats.needs_review)} in review · ${num(stats.underpaid_held)} underpaid held`,
      icon: AlertTriangle,
      tone:
        stats.needs_review + stats.underpaid_held > 0 ? "warning" : "default",
    },
  ]
  return <StatCards items={items} />
}

/* ---------------------------------- List ----------------------------------- */

export function DepositsListPage() {
  usePageTitle("Deposits")
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const status = params.get("status") ?? "all"
  const gateway = params.get("gateway") ?? "all"
  const from = params.get("from") ?? ""
  const to = params.get("to") ?? ""
  const sort = (params.get("sort") ?? "newest") as DepositSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminDeposit[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    if (search.trim() === q) return
    const id = window.setTimeout(() => setParam("q", search.trim(), ""), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  const filters: DepositFilters = {
    q: q || undefined,
    status: statusQuery(status),
    gateway: gateway === "all" ? undefined : (gateway as Gateway),
    from: from || undefined,
    to: to || undefined,
    sort: sort === "newest" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const [reloadTick, setReloadTick] = React.useState(0)
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    listDeposits(JSON.parse(requestKey) as DepositFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load deposits."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey, reloadTick])

  const reload = () => setReloadTick((t) => t + 1)

  const columns: Column<AdminDeposit>[] = [
    {
      id: "deposit",
      header: "Deposit",
      cell: (d) => (
        <div className="min-w-0">
          <Link
            to={`/deposits/${d.id}`}
            className="font-semibold text-primary hover:underline"
          >
            #{depositNumber(d.uuid)}
          </Link>
          <p className="text-xs text-muted-foreground">
            {gatewayLabel(d.gateway)}
            {d.network ? ` · ${d.network}` : ""}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (d) => <CustomerCell user={d.user} userId={d.user_id} />,
    },
    {
      id: "requested",
      header: "Requested",
      align: "right",
      serverSort: "amount_high",
      cell: (d) => <span className="tabular-nums">{fmt(d.requested)}</span>,
    },
    {
      id: "paid",
      header: "Paid",
      align: "right",
      cell: (d) => (
        <span className="text-muted-foreground tabular-nums">
          {fmt(d.paid)}
        </span>
      ),
    },
    {
      id: "credited",
      header: "Credited",
      align: "right",
      cell: (d) => (
        <span
          className={cn(
            "font-medium tabular-nums",
            d.credited && "text-success"
          )}
        >
          {fmt(d.credited)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (d) => <StatusBadge status={d.status} />,
    },
    {
      id: "date",
      header: "Created",
      cell: (d) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTimeWithYear(d.created_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" ||
    status !== "all" ||
    gateway !== "all" ||
    from !== "" ||
    to !== "" ||
    sort !== "newest"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposits"
        description="Wallet funding through Cryptomus (crypto) and Bachs (local). Deposits are only ever credited from the gateway's own API."
      />
      <DepositsNav />
      <DepositStatCards />

      {error && (
        <Notice tone="danger" title="Couldn't load deposits">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(d) => d.id}
        rowHref={(d) => `/deposits/${d.id}`}
        minWidth={1100}
        caption="Deposits"
        empty={{
          title: filtersActive ? "No deposits match" : "No deposits yet",
          description: filtersActive
            ? "Try a different search or clear the filters."
            : "Deposits customers start will show up here.",
        }}
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p), "1"),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1", "1")
          },
          sort: sort === "newest" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "newest", "newest"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Deposit number, gateway reference or customer"
            />
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <Select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => setParam("status", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">All statuses</option>
                {DEPOSIT_STATUS_GROUPS.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
                <option disabled>──────────</option>
                {DEPOSIT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by gateway"
                value={gateway}
                onChange={(e) => setParam("gateway", e.target.value)}
                className="w-full sm:w-40"
              >
                <option value="all">All gateways</option>
                {GATEWAYS.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} ({g.note})
                  </option>
                ))}
              </Select>
              <Input
                type="date"
                aria-label="Created from"
                value={from}
                max={to || undefined}
                onChange={(e) => setParam("from", e.target.value, "")}
                className="w-full sm:w-40"
              />
              <Input
                type="date"
                aria-label="Created until"
                value={to}
                min={from || undefined}
                onChange={(e) => setParam("to", e.target.value, "")}
                className="w-full sm:w-40"
              />
              <div className={cn(!filtersActive && "col-span-2 sm:col-span-1")}>
                <Select
                  aria-label="Sort deposits"
                  value={sort}
                  onChange={(e) => setParam("sort", e.target.value, "newest")}
                  className="w-full sm:w-40"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              {filtersActive && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setSearch("")
                    setParams({}, { replace: true })
                  }}
                >
                  <X /> Clear filters
                </Button>
              )}
            </div>
          </>
        }
        actions={(d) => (
          <div className="flex items-center justify-end gap-1.5">
            <ViewLink deposit={d} />
            <ReverifyButton deposit={d} onDone={reload} />
          </div>
        )}
        mobileCard={(d) => <DepositCard deposit={d} />}
      />
    </div>
  )
}

function ViewLink({
  deposit,
  stretch = false,
}: {
  deposit: AdminDeposit
  stretch?: boolean
}) {
  return (
    <Link
      to={`/deposits/${deposit.id}`}
      className={cn(
        buttonVariants({ variant: "outline", size: stretch ? "sm" : "xs" }),
        stretch && "w-full"
      )}
      aria-label={`View deposit ${depositNumber(deposit.uuid)}`}
    >
      <Eye /> View
    </Link>
  )
}

/** Re-verify from the list (admins, while the deposit can still be checked). */
function ReverifyButton({
  deposit,
  onDone,
}: {
  deposit: AdminDeposit
  onDone: () => void
}) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)
  if (!isAdmin || reverifyBlockedBy(deposit, isAdmin) !== null) return null
  const run = async () => {
    setBusy(true)
    try {
      const next = await reverifyDeposit(deposit.id)
      if (next.ledger_entry_id !== null && deposit.ledger_entry_id === null)
        toast.success(
          "Deposit credited",
          next.credited
            ? `${fmt(next.credited)} added to the wallet.`
            : undefined
        )
      else
        toast.info(
          "Checked with the gateway",
          `The gateway says: ${next.provider_status ?? "no status"}.`
        )
      onDone()
    } catch (err) {
      toast.error("Couldn't re-verify", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={run}
      disabled={busy}
      aria-label={`Re-verify deposit ${depositNumber(deposit.uuid)} with the gateway`}
      title="Re-verify with the gateway"
    >
      {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
    </Button>
  )
}

function DepositCard({ deposit }: { deposit: AdminDeposit }) {
  const facts: [string, React.ReactNode][] = [
    ["Requested", fmt(deposit.requested)],
    ["Credited", fmt(deposit.credited)],
    ["Gateway", gatewayLabel(deposit.gateway)],
    ["Created", dateTime(deposit.created_at)],
  ]
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`/deposits/${deposit.id}`}
            className="font-semibold text-primary hover:underline"
          >
            #{depositNumber(deposit.uuid)}
          </Link>
          {deposit.network && (
            <p className="truncate text-xs text-muted-foreground">
              {deposit.network}
            </p>
          )}
        </div>
        <StatusBadge status={deposit.status} />
      </div>
      <CustomerCell user={deposit.user} userId={deposit.user_id} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/40 p-3 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <ViewLink deposit={deposit} stretch />
    </div>
  )
}

/* --------------------------------- Detail ---------------------------------- */

export function DepositDetailPage() {
  const { id } = useParams()
  const depositId = Number(id)
  const valid = Number.isInteger(depositId) && depositId > 0
  const [deposit, setDeposit] = React.useState<AdminDeposit | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    if (!valid) return
    const ctrl = new AbortController()
    getDeposit(depositId, ctrl.signal)
      .then((d) => {
        setDeposit(d)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [depositId, valid, version])

  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  const pending = deposit?.id === depositId && deposit.status === "pending"
  React.useEffect(() => {
    if (!pending) return
    const t = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(t)
  }, [pending, reload])

  if (!valid) return <NotFoundPage />
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!deposit || deposit.id !== depositId) {
    return error ? (
      <Notice tone="danger" title="Couldn't load this deposit">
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
  return <DepositDetail deposit={deposit} onChange={setDeposit} />
}

function DepositDetail({
  deposit,
  onChange,
}: {
  deposit: AdminDeposit
  onChange: (d: AdminDeposit) => void
}) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)
  const number = depositNumber(deposit.uuid)
  usePageTitle(`Deposit #${number}`)

  const blocked = reverifyBlockedBy(deposit, isAdmin)
  const holdReason =
    typeof deposit.meta?.hold_reason === "string"
      ? deposit.meta.hold_reason
      : null
  const open =
    deposit.status === "pending" &&
    (!deposit.expires_at || new Date(deposit.expires_at) > new Date())
  const events = deposit.events ?? []

  const reverify = async () => {
    setBusy(true)
    try {
      const next = await reverifyDeposit(deposit.id)
      onChange(next)
      if (next.ledger_entry_id !== null && deposit.ledger_entry_id === null)
        toast.success(
          "Deposit credited",
          `${fmt(next.credited)} added to the wallet.`
        )
      else
        toast.info(
          "Checked with the gateway",
          `The gateway says: ${next.provider_status ?? "no status"}. ${next.status === deposit.status ? "Nothing changed." : `Now ${humanize(next.status).toLowerCase()}.`}`
        )
    } catch (err) {
      toast.error("Couldn't re-verify", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/deposits", label: "Deposits" }}
        title={`Deposit #${number}`}
        meta={<StatusBadge status={deposit.status} />}
        description={`${gatewayLabel(deposit.gateway)} · ${fmt(deposit.requested)} requested · created ${dateTime(deposit.created_at)}`}
        actions={
          isAdmin ? (
            blocked ? (
              <span title={blocked} className="cursor-not-allowed">
                <Button variant="outline" disabled>
                  <RefreshCw /> Re-verify with gateway
                </Button>
                <span className="sr-only">{blocked}</span>
              </span>
            ) : (
              <Button variant="outline" onClick={reverify} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                Re-verify with gateway
              </Button>
            )
          ) : undefined
        }
      />

      {holdReason && deposit.ledger_entry_id === null && (
        <Notice
          tone="warning"
          title={
            deposit.status === "underpaid"
              ? "Underpaid and held"
              : "Held for review"
          }
        >
          {HOLD_REASONS[holdReason] ?? humanize(holdReason)}
          {deposit.paid &&
            ` The gateway reported ${fmt(deposit.paid)} received.`}
        </Notice>
      )}
      {deposit.status === "underpaid" && deposit.ledger_entry_id !== null && (
        <Notice title="Underpaid, credited">
          {fmt(deposit.paid)} arrived against {fmt(deposit.requested)}{" "}
          requested. What arrived was credited, because this gateway's "credit
          underpaid" setting is on.
        </Notice>
      )}
      {deposit.status === "needs_review" && !holdReason && (
        <Notice tone="warning" title="Needs review">
          The gateway's answer couldn't be settled automatically. Re-verify with
          the gateway; nothing is credited unless it says the payment is
          complete.
        </Notice>
      )}
      {!isAdmin && (
        <Notice title="Assistant access">
          Re-verifying with the gateway and webhook headers are limited to
          admins.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <SectionCard title="Payment">
            <DetailList
              items={[
                ["Status", <StatusBadge key="s" status={deposit.status} />],
                ["Gateway", gatewayLabel(deposit.gateway)],
                ["Requested", fmt(deposit.requested)],
                ["Paid", fmt(deposit.paid)],
                ["Fee", fmt(deposit.fee)],
                ...(deposit.spread
                  ? ([
                      [
                        "FX spread kept",
                        <span key="sp">
                          {fmt(deposit.spread.local)}{" "}
                          <span className="text-xs text-muted-foreground">
                            ({fmt(deposit.spread.usd)} at{" "}
                            {Number(deposit.spread.market_rate).toLocaleString(
                              "en-US",
                              { maximumFractionDigits: 2 }
                            )}{" "}
                            {deposit.spread.local.currency} per USD, the market
                            rate)
                          </span>
                        </span>,
                      ],
                    ] as [string, React.ReactNode][])
                  : []),
                [
                  "Credited to wallet",
                  <span
                    key="c"
                    className={cn(
                      "font-semibold",
                      deposit.credited && "text-success"
                    )}
                  >
                    {deposit.credited ? fmt(deposit.credited) : "Not credited"}
                  </span>,
                ],
                ["Network", deposit.network ?? "—"],
                [
                  "Address",
                  deposit.address ? (
                    <span
                      key="a"
                      className="inline-flex max-w-full items-start gap-1"
                    >
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] break-all">
                        {deposit.address}
                      </code>
                      <CopyButton
                        text={deposit.address}
                        label="Address copied"
                      />
                    </span>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Checkout",
                  deposit.checkout_url ? (
                    <a
                      key="u"
                      href={deposit.checkout_url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      {open ? "Open checkout" : "Checkout (closed)"}
                      <ExternalLink className="size-3.5" />
                    </a>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Expires",
                  deposit.expires_at ? fullDateTime(deposit.expires_at) : "—",
                ],
                [
                  "Last checked",
                  deposit.last_checked_at
                    ? fullDateTime(deposit.last_checked_at)
                    : "Never",
                ],
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Gateway events"
            description="Every webhook received for this deposit, oldest first. Webhooks only trigger a check with the gateway's API; they never credit anything themselves."
          >
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No webhook received yet.
              </p>
            ) : (
              <ol className="space-y-3">
                {events.map((e) => (
                  <WebhookItem key={e.id} event={e} />
                ))}
              </ol>
            )}
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Customer">
            <div className="space-y-3">
              <CustomerCell user={deposit.user} userId={deposit.user_id} />
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Link
                  to={`/users/${deposit.user_id}/wallet`}
                  className="text-[13px] font-medium text-primary hover:underline"
                >
                  Wallet and ledger
                </Link>
                <Link
                  to={`/users/${deposit.user_id}/deposits`}
                  className="text-[13px] font-medium text-primary hover:underline"
                >
                  All their deposits
                </Link>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="References">
            <DetailList
              items={[
                [
                  "Deposit number",
                  <Mono key="n" copy>
                    {number}
                  </Mono>,
                ],
                [
                  "Deposit UUID",
                  <Mono key="u" copy>
                    {deposit.uuid}
                  </Mono>,
                ],
                [
                  "Gateway reference",
                  deposit.gateway_reference ? (
                    <Mono key="r" copy>
                      {deposit.gateway_reference}
                    </Mono>
                  ) : (
                    "None"
                  ),
                ],
                [
                  "Gateway status",
                  deposit.provider_status ? (
                    <Mono key="p">{deposit.provider_status}</Mono>
                  ) : (
                    "—"
                  ),
                ],
                [
                  "Ledger entry",
                  deposit.ledger_entry_id && deposit.ledger_reference ? (
                    <Link
                      key="l"
                      to={`/users/${deposit.user_id}/wallet`}
                      className="font-mono text-[12px] break-all text-primary hover:underline"
                    >
                      {deposit.ledger_reference}
                    </Link>
                  ) : (
                    "Not credited"
                  ),
                ],
              ]}
            />
          </SectionCard>

          {deposit.meta && Object.keys(deposit.meta).length > 0 && (
            <SectionCard
              title="Gateway details"
              description="What the gateway told us, as stored."
            >
              <JsonBlock value={deposit.meta} />
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  )
}

/** One webhook: type, signature, result, and its payload (headers for admins). */
export function WebhookItem({
  event: e,
  showDeposit = false,
}: {
  event: PaymentEvent
  showDeposit?: boolean
}) {
  return (
    <li className="rounded-xl border p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <code className="font-mono text-[12px] font-semibold break-all">
            {e.event_type ?? "unknown event"}
          </code>
          <Badge tone={e.signature_valid ? "success" : "danger"}>
            {e.signature_valid ? "Signature valid" : "Signature invalid"}
          </Badge>
          {showDeposit &&
            (e.deposit_id ? (
              <Link
                to={`/deposits/${e.deposit_id}`}
                className="text-xs font-medium text-primary hover:underline"
              >
                Deposit #{e.deposit_id}
              </Link>
            ) : (
              <Badge tone="warning">No deposit</Badge>
            ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {gatewayLabel(e.gateway)} · {dateTime(e.created_at)}
        </span>
      </div>
      <p className="mt-1.5 text-[13px] break-words text-muted-foreground">
        Result: {e.result ? humanize(e.result) : "not processed"}
        {e.ip && ` · from ${e.ip}`}
        {e.event_id && ` · ${e.event_id}`}
      </p>
      {e.payload && <JsonBlock value={e.payload} className="mt-2.5 max-h-48" />}
      {e.headers && Object.keys(e.headers).length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            Headers
          </summary>
          <JsonBlock value={e.headers} className="mt-1.5 max-h-40" />
        </details>
      )}
    </li>
  )
}
