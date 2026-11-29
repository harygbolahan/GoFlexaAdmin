import * as React from "react"
import { Link } from "react-router-dom"
import { Wallet, X } from "lucide-react"
import { AuditChanges } from "@/components/audit-changes"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Input,
  Segmented,
  Select,
  type BadgeTone,
} from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Notice } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { humanize, verticalLabel, type Vertical } from "@/data/common"
import { errorMessage, type Page, type PageMeta } from "@/lib/api/client"
import type { AuditEntry } from "@/lib/api/dashboard"
import {
  getWallet,
  LEDGER_TYPES,
  userAuditTrail,
  userDeposits,
  userOrders,
  type AdminDepositRow,
  type AdminOrderRow,
  type LedgerEntry,
  type WalletInfo,
} from "@/lib/api/users"
import { orderNumber } from "@/lib/api/orders"
import { actorName, describeAudit } from "@/lib/audit"
import { useUser } from "@/pages/users/user-detail"
import {
  userEarlierHistory,
  userEarlierSummary,
  type LegacyHistoryRow,
  type LegacyKind,
} from "@/lib/api/imports"
import { dateTime, money, usd } from "@/lib/format"
import { cn } from "@/lib/utils"

/* Sub-pages of /users/:id. Each is its own route. */

const amountOf = (m: { amount: string; currency: string }) =>
  money(Number(m.amount), m.currency)

/**
 * One server page of rows for `key`, refetched when the key changes. Keeps
 * the last page on screen while the next one loads.
 */
function usePaged<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<Page<T>>
) {
  const [rows, setRows] = React.useState<T[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const loadRef = React.useRef(load)
  React.useEffect(() => {
    loadRef.current = load
  })

  React.useEffect(() => {
    const ctrl = new AbortController()
    loadRef
      .current(ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
      .finally(() => !ctrl.signal.aborted && setSettledKey(key))
    return () => ctrl.abort()
  }, [key])

  return { rows, meta, error, loading: settledKey !== key }
}

function paging(
  meta: PageMeta | null,
  page: number,
  loading: boolean,
  setPage: (p: number) => void
) {
  return {
    page: meta?.current_page ?? page,
    lastPage: meta?.last_page ?? 1,
    total: meta?.total ?? 0,
    perPage: meta?.per_page ?? 25,
    loading,
    onPageChange: setPage,
  }
}

/* --------------------------------- Wallet ---------------------------------- */

export function UserWalletPage() {
  const { user, perms, openAdjust } = useUser()
  const [page, setPage] = React.useState(1)
  const [type, setType] = React.useState("all")
  const [from, setFrom] = React.useState("")
  const [to, setTo] = React.useState("")
  const [wallet, setWallet] = React.useState<WalletInfo | null>(null)

  // A wallet change on the parent (an adjustment) shows up in the balance.
  const key = JSON.stringify([
    user.id,
    page,
    type,
    from,
    to,
    user.wallet_balance?.amount,
  ])
  const { rows, meta, error, loading } = usePaged<LedgerEntry>(
    key,
    async (signal) => {
      const res = await getWallet(
        user.id,
        {
          page,
          per_page: 25,
          type: type === "all" ? undefined : type,
          from: from || undefined,
          to: to || undefined,
        },
        signal
      )
      setWallet(res.wallet)
      return { data: res.entries, meta: res.meta }
    }
  )

  const filtering = type !== "all" || from !== "" || to !== ""
  const reset = (fn: () => void) => {
    fn()
    setPage(1)
  }

  const columns: Column<LedgerEntry>[] = [
    {
      id: "date",
      header: "Date",
      cell: (e) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(e.created_at)}
        </span>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: (e) => (
        <Badge tone={Number(e.amount.amount) >= 0 ? "success" : "neutral"}>
          {humanize(e.type)}
        </Badge>
      ),
    },
    {
      id: "desc",
      header: "Description",
      cell: (e) => (
        <div className="min-w-0">
          <p className="max-w-80 truncate">{e.description ?? "—"}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {e.reference}
          </p>
        </div>
      ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      cell: (e) => {
        const n = Number(e.amount.amount)
        return (
          <span
            className={cn(
              "font-medium tabular-nums",
              n >= 0 ? "text-success" : "text-foreground"
            )}
          >
            {n >= 0 ? "+" : "−"}
            {usd(Math.abs(n))}
          </span>
        )
      },
    },
    {
      id: "balance",
      header: "Balance after",
      align: "right",
      cell: (e) => (
        <span className="text-muted-foreground tabular-nums">
          {usd(Number(e.balance_after.amount))}
        </span>
      ),
    },
  ]

  const balance = Number(
    wallet?.balance.amount ?? user.wallet_balance?.amount ?? 0
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <p className="text-[13px] text-muted-foreground">Current balance</p>
          <p className="font-heading text-3xl font-semibold tabular-nums">
            {usd(balance)}
          </p>
          {wallet && (
            <p className="mt-1 text-[13px] text-muted-foreground">
              Spent today {amountOf(wallet.spent_today)}
              {wallet.daily_limit
                ? ` of ${amountOf(wallet.daily_limit)} daily limit · ${wallet.remaining_today ? amountOf(wallet.remaining_today) : usd(0)} left`
                : " · no daily limit"}
            </p>
          )}
        </div>
        {perms.adjustWallet && user.deleted_at === null && (
          <Button variant="outline" onClick={openAdjust}>
            <Wallet /> Adjust wallet
          </Button>
        )}
      </div>
      {error && (
        <Notice tone="danger" title="Couldn't load the ledger">
          {error}
        </Notice>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(e) => e.id}
        minWidth={700}
        caption="Wallet ledger"
        empty={{
          title: filtering ? "No entries match" : "No ledger entries yet",
        }}
        server={paging(meta, page, loading, setPage)}
        toolbar={
          <>
            <Select
              aria-label="Filter by type"
              value={type}
              onChange={(e) => reset(() => setType(e.target.value))}
              className="w-44"
            >
              <option value="all">All types</option>
              {LEDGER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {humanize(t)}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              aria-label="From date"
              value={from}
              max={to || undefined}
              onChange={(e) => reset(() => setFrom(e.target.value))}
              className="w-40"
            />
            <Input
              type="date"
              aria-label="To date"
              value={to}
              min={from || undefined}
              onChange={(e) => reset(() => setTo(e.target.value))}
              className="w-40"
            />
            {filtering && (
              <Button
                variant="ghost"
                onClick={() =>
                  reset(() => {
                    setType("all")
                    setFrom("")
                    setTo("")
                  })
                }
              >
                <X /> Clear
              </Button>
            )}
          </>
        }
      />
    </div>
  )
}

/* --------------------------------- Orders ---------------------------------- */

export function UserOrdersPage() {
  const { user } = useUser()
  const [page, setPage] = React.useState(1)
  const { rows, meta, error, loading } = usePaged<AdminOrderRow>(
    `${user.id}:${page}`,
    (signal) => userOrders(user.id, page, signal)
  )

  const columns: Column<AdminOrderRow>[] = [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div>
          <Link
            to={`/orders/${o.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{orderNumber(o.uuid)}
          </Link>
          <p className="max-w-64 truncate text-xs text-muted-foreground">
            {o.description}
          </p>
        </div>
      ),
    },
    {
      id: "service",
      header: "Service",
      cell: (o) => (
        <div>
          <p>{verticalLabel(o.vertical as Vertical)}</p>
          <p className="text-xs text-muted-foreground">
            {o.provider?.label ?? o.server}
          </p>
        </div>
      ),
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      cell: (o) => (
        <div className="tabular-nums">
          <p className="font-medium">{amountOf(o.total_price)}</p>
          {o.refunded && (
            <p className="text-xs text-muted-foreground">
              Refunded {amountOf(o.refunded)}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (o) => <StatusBadge status={o.status} />,
    },
    {
      id: "date",
      header: "Placed",
      cell: (o) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(o.created_at)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      {error && (
        <Notice tone="danger" title="Couldn't load orders">
          {error}
        </Notice>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(o) => o.uuid}
        rowHref={(o) => `/orders/${o.uuid}`}
        minWidth={680}
        caption="Orders from this user"
        empty={{
          title: "No orders yet",
          description: "Orders this user places will show up here.",
        }}
        server={paging(meta, page, loading, setPage)}
      />
    </div>
  )
}

/* -------------------------------- Deposits --------------------------------- */

export function UserDepositsPage() {
  const { user } = useUser()
  const [page, setPage] = React.useState(1)
  const { rows, meta, error, loading } = usePaged<AdminDepositRow>(
    `${user.id}:${page}`,
    (signal) => userDeposits(user.id, page, signal)
  )

  const columns: Column<AdminDepositRow>[] = [
    {
      id: "ref",
      header: "Deposit",
      cell: (d) => (
        <div>
          <Link
            to={`/deposits/${d.id}`}
            className="font-semibold text-primary hover:underline"
          >
            {d.gateway_reference ?? `#${d.id}`}
          </Link>
          <p className="text-xs text-muted-foreground capitalize">
            {d.gateway}
          </p>
        </div>
      ),
    },
    {
      id: "requested",
      header: "Requested",
      align: "right",
      cell: (d) => (
        <span className="tabular-nums">{amountOf(d.requested)}</span>
      ),
    },
    {
      id: "credited",
      header: "Credited",
      align: "right",
      cell: (d) => (
        <span className="tabular-nums">
          {d.credited ? amountOf(d.credited) : "—"}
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
          {dateTime(d.created_at)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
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
        minWidth={640}
        caption="Deposits from this user"
        empty={{ title: "No deposits yet" }}
        server={paging(meta, page, loading, setPage)}
      />
    </div>
  )
}

/* ------------------------------- Audit trail ------------------------------- */

export function UserAuditPage() {
  const { user, perms } = useUser()
  if (!perms.auditTrail) {
    return (
      <Notice tone="info" title="Admins only">
        Only admins can read the audit trail.
      </Notice>
    )
  }
  return <AuditTrail userId={user.id} />
}

function AuditTrail({ userId }: { userId: number }) {
  const [page, setPage] = React.useState(1)
  const { rows, meta, error, loading } = usePaged<AuditEntry>(
    `${userId}:${page}`,
    (signal) => userAuditTrail(userId, page, signal)
  )

  const columns: Column<AuditEntry>[] = [
    {
      id: "date",
      header: "When",
      cell: (a) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(a.created_at)}
        </span>
      ),
    },
    {
      id: "action",
      header: "Action",
      cell: (a) => {
        const { text, to } = describeAudit(a)
        return (
          <div className="min-w-0">
            {to ? (
              <Link to={to} className="hover:text-primary">
                {text}
              </Link>
            ) : (
              <p>{text}</p>
            )}
            <code className="font-mono text-[11px] text-muted-foreground">
              {a.action}
            </code>
          </div>
        )
      },
    },
    {
      id: "who",
      header: "Done by",
      cell: (a) =>
        a.actor ? (
          <Link to={`/users/${a.actor.id}`} className="hover:text-primary">
            {actorName(a)}
          </Link>
        ) : (
          "System"
        ),
    },
    {
      id: "what",
      header: "Changes",
      cell: (a) => <AuditChanges changes={a.changes} />,
    },
  ]

  return (
    <div className="space-y-4">
      {error && (
        <Notice tone="danger" title="Couldn't load the audit trail">
          {error}
        </Notice>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(a) => a.id}
        minWidth={760}
        caption="Audit trail"
        empty={{
          title: "Nothing recorded",
          description: "Actions done to this user, and by them, appear here.",
        }}
        server={paging(meta, page, loading, setPage)}
      />
    </div>
  )
}

/* ----------------------------- Earlier history ------------------------------ */

const EARLIER_KINDS: { value: LegacyKind; label: string }[] = [
  { value: "funding", label: "Funding" },
  { value: "number", label: "Numbers" },
  { value: "boosting", label: "Boosting" },
  { value: "data", label: "Data & airtime" },
]

const EARLIER_TONE: Record<string, BadgeTone> = {
  failed: "danger",
  completed: "success",
  refunded: "info",
  partial: "warning",
  processing: "info",
  pending: "neutral",
  cancelled: "neutral",
  expired: "neutral",
}

/**
 * The funding, number, boosting and data records brought over from the old
 * site (naira, read-only), with the old site's own descriptions.
 */
export function UserEarlierHistoryPage() {
  const { user } = useUser()
  const [kind, setKind] = React.useState<LegacyKind>("funding")
  const [page, setPage] = React.useState(1)
  const [search, setSearch] = React.useState("")
  const [summary, setSummary] = React.useState<Record<
    LegacyKind,
    number
  > | null>(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    userEarlierSummary(user.id, ctrl.signal)
      .then(setSummary)
      .catch(() => undefined)
    return () => ctrl.abort()
  }, [user.id])

  const key = JSON.stringify([user.id, kind, page, search])
  const { rows, meta, error, loading } = usePaged<LegacyHistoryRow>(
    key,
    (signal) =>
      userEarlierHistory(
        user.id,
        { kind, page, per_page: 25, q: search },
        signal
      )
  )

  const columns: Column<LegacyHistoryRow>[] = [
    {
      id: "date",
      header: "Date",
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {r.occurred_at ? dateTime(r.occurred_at) : "—"}
        </span>
      ),
    },
    {
      id: "what",
      header: "What",
      cell: (r) => (
        <div className="max-w-96 min-w-0">
          <p className="truncate font-medium">{r.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[
              r.details.from && `from ${r.details.from}`,
              r.details.phone_number,
              r.details.sms_code && `code ${r.details.sms_code}`,
              r.details.type,
              r.details.link,
              r.details.quantity !== undefined && `qty ${r.details.quantity}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {r.details.raw && (
            <p
              className="truncate font-mono text-[11px] text-muted-foreground"
              title={r.details.raw}
            >
              {r.details.raw}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <Badge tone={EARLIER_TONE[r.status] ?? "neutral"}>
          {humanize(r.status)}
        </Badge>
      ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      cell: (r) => (
        <span className="font-medium tabular-nums">{amountOf(r.amount)}</span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <Notice title="From the old site">
        Read-only records in naira, brought over with the customer. They don't
        affect the wallet or levels.
      </Notice>
      {error && (
        <Notice tone="danger" title="Couldn't load the earlier history">
          {error}
        </Notice>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(r) => r.id}
        minWidth={760}
        caption="Earlier history"
        empty={{
          title: "Nothing here",
          description: "No records of this kind came over.",
        }}
        server={paging(meta, page, loading, setPage)}
        toolbar={
          <>
            <Segmented
              label="Kind"
              value={kind}
              onChange={(k) => {
                setKind(k)
                setPage(1)
              }}
              options={EARLIER_KINDS.map((k) => ({
                value: k.value,
                label: summary
                  ? `${k.label} (${summary[k.value] ?? 0})`
                  : k.label,
              }))}
            />
            <Input
              aria-label="Search"
              placeholder="Search"
              className="max-w-56"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </>
        }
      />
    </div>
  )
}
