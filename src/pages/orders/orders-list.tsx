import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Download, Eye, Loader2, X } from "lucide-react"
import { useAuth } from "@/auth/auth"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, Select } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Avatar, CopyButton, Notice, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { humanize, VERTICALS, verticalLabel } from "@/data/common"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import {
  amount,
  listOrders,
  listProviders,
  ORDER_STATUSES,
  orderNumber,
  STATUS_GROUPS,
  type AdminOrder,
  type OrderFilters,
  type OrderSort,
  type OrderVertical,
  type ProviderOption,
} from "@/lib/api/orders"
import { usePageTitle } from "@/lib/hooks"
import { dateTime, money, num, usd4 } from "@/lib/format"
import { cn } from "@/lib/utils"

const PER_PAGE = 25
const EXPORT_PAGE = 100
const EXPORT_CAP = 5000

const SORTS: { value: OrderSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "total_high", label: "Highest total" },
  { value: "total_low", label: "Lowest total" },
]

/** The status filter holds one status or a group key; the API takes a comma list. */
const statusQuery = (key: string): string | undefined => {
  if (key === "all") return undefined
  const group = STATUS_GROUPS.find((g) => g.key === key)
  return group ? group.statuses.join(",") : key
}

const fmt = (m: { amount: string; currency: string }) =>
  money(Number(m.amount), m.currency)

/** "Nov 22, 2026, 3:04 PM". */
const dateTimeWithYear = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

export function OrdersListPage() {
  usePageTitle("Orders")
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const status = params.get("status") ?? "all"
  const vertical = params.get("vertical") ?? "all"
  const provider = params.get("provider") ?? "all"
  const sort = (params.get("sort") ?? "newest") as OrderSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminOrder[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [providers, setProviders] = React.useState<ProviderOption[]>([])
  const [exporting, setExporting] = React.useState(false)

  // The header search box navigates here with ?q=, so follow outside changes.
  const [lastQ, setLastQ] = React.useState(q)
  if (q !== lastQ) {
    setLastQ(q)
    setSearch(q)
  }

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          // A supplier belongs to one service.
          if (key === "vertical") next.delete("provider")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  // Search as you type, a moment after the last key.
  React.useEffect(() => {
    if (search.trim() === q) return
    const id = window.setTimeout(() => setParam("q", search.trim(), ""), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  // Suppliers are an admin-only list.
  React.useEffect(() => {
    if (!isAdmin) return
    const ctrl = new AbortController()
    listProviders(ctrl.signal)
      .then(setProviders)
      .catch(() => {})
    return () => ctrl.abort()
  }, [isAdmin])

  const filters: OrderFilters = {
    q: q || undefined,
    status: statusQuery(status),
    vertical: vertical === "all" ? undefined : (vertical as OrderVertical),
    provider_id:
      isAdmin && provider !== "all" ? Number(provider) || undefined : undefined,
    sort: sort === "newest" ? undefined : sort,
    page,
    per_page: PER_PAGE,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const query = JSON.parse(requestKey) as OrderFilters
    listOrders(query, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load orders."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const visibleProviders = providers.filter(
    (p) => vertical === "all" || p.vertical === vertical
  )

  const exportCsv = async () => {
    setExporting(true)
    try {
      const all: AdminOrder[] = []
      let p = 1
      let last = 1
      do {
        const res = await listOrders({
          ...filters,
          page: p,
          per_page: EXPORT_PAGE,
        })
        all.push(...res.data)
        last = res.meta.last_page
        p += 1
      } while (p <= last && all.length < EXPORT_CAP)

      const rowsOut = all.slice(0, EXPORT_CAP)
      const cell = (v: unknown) => {
        const s = v === null || v === undefined ? "" : String(v)
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const header = [
        "order",
        "uuid",
        "username",
        "email",
        "service",
        "server",
        ...(isAdmin ? ["supplier"] : []),
        "description",
        "quantity",
        "total",
        "refunded",
        ...(isAdmin ? ["cost_usd", "margin"] : []),
        "currency",
        "status",
        "created_at",
      ]
      const lines = rowsOut.map((o) =>
        [
          orderNumber(o.uuid),
          o.uuid,
          o.user?.username ?? "",
          o.user?.email ?? "",
          o.vertical,
          o.server,
          ...(isAdmin ? [o.provider.slug] : []),
          o.description,
          o.quantity,
          o.total_price.amount,
          o.refunded?.amount ?? "",
          ...(isAdmin ? [o.cost_usd?.amount ?? "", o.margin?.amount ?? ""] : []),
          o.total_price.currency,
          o.status,
          o.created_at,
        ]
          .map(cell)
          .join(",")
      )
      const blob = new Blob([[header.join(","), ...lines].join("\n")], {
        type: "text/csv",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "goflexa-orders.csv"
      a.click()
      URL.revokeObjectURL(url)
      toast.success(
        "Export ready",
        all.length > EXPORT_CAP || p <= last
          ? `The first ${num(EXPORT_CAP)} orders were saved. Narrow the filters to export the rest.`
          : `${num(rowsOut.length)} order${rowsOut.length === 1 ? "" : "s"} saved to goflexa-orders.csv.`
      )
    } catch (err) {
      toast.error("Export failed", errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const columns: Column<AdminOrder>[] = [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div className="min-w-0">
          <Link
            to={`/orders/${o.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{orderNumber(o.uuid)}
          </Link>
          <p className="max-w-60 truncate text-xs text-muted-foreground">
            {o.description}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (o) => <Customer order={o} />,
    },
    {
      id: "service",
      header: "Service",
      cell: (o) => (
        <div>
          <p>{verticalLabel(o.vertical)}</p>
          <p className="text-xs text-muted-foreground">
            {o.server}
            {isAdmin && o.provider.slug !== o.server && ` · ${o.provider.slug}`}
          </p>
        </div>
      ),
    },
    {
      id: "total",
      header: "Total",
      align: "right",
      serverSort: "total_high",
      cell: (o) => (
        <div className="tabular-nums">
          <p className="font-medium">{fmt(o.total_price)}</p>
          {o.refunded && (
            <p className="text-xs text-muted-foreground">
              Refunded {fmt(o.refunded)}
            </p>
          )}
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            id: "margin",
            header: "Margin",
            align: "right",
            cell: (o) => <Margin order={o} />,
          } satisfies Column<AdminOrder>,
        ]
      : []),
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
          {dateTimeWithYear(o.created_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" ||
    status !== "all" ||
    vertical !== "all" ||
    provider !== "all" ||
    sort !== "newest"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Every purchase across numbers, eSIM, boosting, data and accounts."
        actions={
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={exporting || (meta?.total ?? 0) === 0}
          >
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            Export CSV
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load orders">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(o) => o.uuid}
        minWidth={isAdmin ? 1080 : 980}
        caption="Orders"
        empty={{
          title: filtersActive ? "No orders match" : "No orders yet",
          description: filtersActive
            ? "Try a different search or clear the filters."
            : "Orders customers place will show up here.",
        }}
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? PER_PAGE,
          loading,
          onPageChange: (p) => setParam("page", String(p), "1"),
          sort: sort === "newest" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "newest", "newest"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Order number, customer, item or reference"
            />
            {/* Two even columns on phones; one row of fixed-width filters from sm up. */}
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <Select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => setParam("status", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">All statuses</option>
                {STATUS_GROUPS.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
                <option disabled>──────────</option>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by service"
                value={vertical}
                onChange={(e) => setParam("vertical", e.target.value)}
                className="w-full sm:w-40"
              >
                <option value="all">All services</option>
                {VERTICALS.map((v) => (
                  <option key={v.key} value={v.key}>
                    {v.label}
                  </option>
                ))}
              </Select>
              {isAdmin && (
                <Select
                  aria-label="Filter by supplier"
                  value={provider}
                  onChange={(e) => setParam("provider", e.target.value)}
                  className="w-full sm:w-40"
                >
                  <option value="all">All suppliers</option>
                  {visibleProviders.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.slug}
                      {vertical === "all" ? ` (${verticalLabel(p.vertical)})` : ""}
                    </option>
                  ))}
                </Select>
              )}
              <div
                className={cn(
                  !isAdmin && !filtersActive && "col-span-2 sm:col-span-1"
                )}
              >
                <Select
                  aria-label="Sort orders"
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
                  className={cn("w-full sm:w-auto", isAdmin && "col-span-2")}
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
        actions={(o) => <RowActions order={o} />}
        mobileCard={(o) => <OrderCard order={o} isAdmin={isAdmin} />}
      />
    </div>
  )
}

/* -------------------------------- Rows & cards ------------------------------- */

function Customer({ order }: { order: AdminOrder }) {
  const u = order.user
  if (!u)
    return <span className="text-muted-foreground">User #{order.user_id}</span>
  return (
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
        <p className="max-w-56 truncate text-xs text-muted-foreground">
          @{u.username} · {u.email}
        </p>
      </div>
    </Link>
  )
}

function Margin({ order }: { order: AdminOrder }) {
  if (!order.margin) return <span className="text-muted-foreground">—</span>
  const m = amount(order.margin)
  return (
    <span
      className={cn(
        "font-medium tabular-nums",
        m < 0 ? "text-destructive" : "text-success"
      )}
    >
      {usd4(m)}
    </span>
  )
}

function RowActions({
  order,
  stretch = false,
}: {
  order: AdminOrder
  stretch?: boolean
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 whitespace-nowrap",
        stretch ? "w-full" : "justify-end"
      )}
    >
      <Link
        to={`/orders/${order.uuid}`}
        className={cn(
          buttonVariants({ variant: "outline", size: stretch ? "sm" : "xs" }),
          stretch && "flex-1"
        )}
        aria-label={`View order ${orderNumber(order.uuid)}`}
      >
        <Eye /> View
      </Link>
      <CopyButton text={order.uuid} label="Order ID copied" />
    </div>
  )
}

/** An order as a card, for phones. */
function OrderCard({ order, isAdmin }: { order: AdminOrder; isAdmin: boolean }) {
  const facts: [string, React.ReactNode][] = [
    ["Total", fmt(order.total_price)],
    ...(isAdmin
      ? ([["Margin", <Margin key="m" order={order} />]] as [string, React.ReactNode][])
      : []),
    ["Service", verticalLabel(order.vertical)],
    ["Server", order.server],
    ["Placed", dateTime(order.created_at)],
    ...(order.refunded
      ? ([["Refunded", fmt(order.refunded)]] as [string, React.ReactNode][])
      : []),
  ]
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`/orders/${order.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{orderNumber(order.uuid)}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {order.description}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <Customer order={order} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/40 p-3 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <RowActions order={order} stretch />
    </div>
  )
}
