import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
} from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { buttonVariants } from "@/components/ui/button"
import { Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { StatusBadge } from "@/components/ui/status"
import {
  errorMessage,
  type PageMeta,
} from "@/lib/api/client"
import { orderNumber } from "@/lib/api/orders"
import {
  REPLACEMENT_STATUS_LABEL,
  REPLACEMENT_VIEWS,
  isOpenClaim,
  listReplacements,
  useReplacementStats,
  type Replacement,
  type ReplacementView,
} from "@/lib/api/replacements"
import { dateTime, fullDateTime, money, num, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const REFRESH_MS = 30_000

const SORTS = [
  { value: "queue", label: "Longest waiting" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const

type Sort = (typeof SORTS)[number]["value"]

/** Each claim has its own page; the order UUID lets it find the claim again. */
const claimPath = (r: Replacement) =>
  `/accounts/replacements/${r.id}?order=${r.order_uuid}`

const price = (r: Replacement) =>
  money(Number(r.unit_price.amount), r.unit_price.currency)

function warrantyText(r: Replacement): { text: string; ended: boolean } | null {
  if (!r.warranty_until) return null
  const ended = new Date(r.warranty_until).getTime() <= Date.now()
  return {
    ended,
    text: ended
      ? `Warranty ended ${timeAgo(r.warranty_until)}`
      : `Warranty until ${dateTime(r.warranty_until)}`,
  }
}

export function ReplacementsPage() {
  usePageTitle("Replacements")
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()
  const view = (params.get("view") ?? "waiting") as ReplacementView
  const sort = (params.get("sort") ?? "queue") as Sort
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const [rows, setRows] = React.useState<Replacement[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [canRefund, setCanRefund] = React.useState(true)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)

  const setParam = React.useCallback(
    (key: string, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      if (search.trim() !== q) setParam("q", search.trim())
    }, 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  React.useEffect(() => {
    const id = window.setInterval(() => setVersion((v) => v + 1), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])

  const queryKey = JSON.stringify([view, sort, page, q])
  const loading = !loadedKey.startsWith(queryKey)

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([view, sort, page, q])
    listReplacements(
      { view, sort, q: q || undefined, page, per_page: perPage },
      ctrl.signal
    )
      .then(({ data, meta, canRefund }) => {
        setRows(data)
        setMeta(meta)
        setCanRefund(canRefund)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(`${key}#${version}`))
    return () => ctrl.abort()
  }, [view, sort, page, q, version, perPage])

  const columns: Column<Replacement>[] = [
    {
      id: "order",
      header: "Order",
      cell: (r) => (
        <div className="min-w-0">
          <Link
            to={`/orders/${r.order_uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{orderNumber(r.order_uuid)}
          </Link>
          <p
            className="max-w-56 truncate text-xs text-muted-foreground"
            title={r.order_description ?? undefined}
          >
            {r.order_description ?? "Accounts"}
          </p>
          <p className="text-xs text-muted-foreground">
            Account {r.credential_position}
            {r.order_quantity > 1 ? ` of ${r.order_quantity}` : ""} · {price(r)}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (r) => <CustomerCell user={r.user} userId={r.user_id} />,
    },
    {
      id: "supplier",
      header: "Supplier",
      cell: (r) => (
        <div className="min-w-0">
          <p className="whitespace-nowrap">
            {r.provider?.slug ?? `#${r.provider_id}`}
          </p>
          {r.supplier_order_ref && (
            <p
              className="max-w-36 truncate font-mono text-[11px] text-muted-foreground"
              title="Supplier order reference"
            >
              {r.supplier_order_ref}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "reason",
      header: "Report",
      cell: (r) => (
        <div className="max-w-72 space-y-0.5">
          <p className="line-clamp-2 text-[13px]" title={r.reason}>
            {r.reason}
          </p>
          {r.admin_note && (
            <p
              className="line-clamp-1 text-xs text-muted-foreground"
              title={r.admin_note}
            >
              Note: {r.admin_note}
            </p>
          )}
          {r.customer_message && (
            <p
              className="line-clamp-1 text-xs text-muted-foreground"
              title={r.customer_message}
            >
              To customer: {r.customer_message}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => {
        const w = isOpenClaim(r) ? warrantyText(r) : null
        return (
          <div className="space-y-1">
            <StatusBadge
              status={r.status}
              label={REPLACEMENT_STATUS_LABEL[r.status]}
            />
            {!isOpenClaim(r) && r.resolved_at && (
              <p
                className="text-xs whitespace-nowrap text-muted-foreground"
                title={fullDateTime(r.resolved_at)}
              >
                {r.resolved_by_name ? `${r.resolved_by_name} · ` : ""}
                {timeAgo(r.resolved_at)}
              </p>
            )}
            {w && (
              <p
                className={cn(
                  "text-xs whitespace-nowrap",
                  w.ended ? "text-warning" : "text-muted-foreground"
                )}
              >
                {w.text}
              </p>
            )}
          </div>
        )
      },
    },
    {
      id: "reported",
      header: "Reported",
      cell: (r) => (
        <span
          className="whitespace-nowrap text-muted-foreground"
          title={fullDateTime(r.created_at)}
        >
          {timeAgo(r.created_at)}
        </span>
      ),
    },
  ]

  const filtered = view !== "waiting" || Boolean(q)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account replacements"
        description="Customers who reported a delivered account within its warranty. Replace it, refund it or decline, and the customer is told."
      />
      <ReplacementStatCards />
      {!canRefund && (
        <Notice tone="info" title="Refunds are left to admins">
          You can wait on the supplier, replace or decline. An admin can refund,
          or allow assistants to in settings.
        </Notice>
      )}
      {error ? (
        <Notice tone="danger" title="Couldn't load claims">
          {errorMessage(error)}{" "}
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </Notice>
      ) : null}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(r) => r.id}
        minWidth={1080}
        caption="Warranty claims"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p)),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1")
          },
        }}
        empty={{
          title: filtered ? "No claims match" : "Nothing waiting",
          description: filtered
            ? "Try other filters."
            : "Reported accounts show up here.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Order number, customer or supplier ref"
            />
            <Select
              aria-label="Show"
              value={view}
              onChange={(e) =>
                setParam(
                  "view",
                  e.target.value === "waiting" ? "" : e.target.value
                )
              }
              className="w-48"
            >
              {REPLACEMENT_VIEWS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.value === "waiting"
                    ? "Waiting (open + supplier)"
                    : v.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Sort"
              value={sort}
              onChange={(e) =>
                setParam(
                  "sort",
                  e.target.value === "queue" ? "" : e.target.value
                )
              }
              className="w-44"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(r) => (
          <div className="flex items-center justify-end gap-1">
            <Link
              to={claimPath(r)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {isOpenClaim(r) ? "Resolve" : "View"}
            </Link>
            <Link
              to={`/orders/${r.order_uuid}`}
              aria-label={`Open order #${orderNumber(r.order_uuid)}`}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            >
              <ExternalLink />
            </Link>
          </div>
        )}
      />
    </div>
  )
}

/* ---------------------------------- Stats --------------------------------- */

/** Shares the sidebar badge's counts (refreshed each minute and on every change here). */
function ReplacementStatCards() {
  const stats = useReplacementStats()
  const items: StatCardItem[] | null = stats && [
    {
      label: "Open",
      value: num(stats.open),
      note: "need a first answer",
      icon: AlertTriangle,
      tone: stats.open > 0 ? "warning" : "default",
    },
    {
      label: "Waiting on supplier",
      value: num(stats.supplier_pending),
      note: "raised with the supplier",
      icon: Clock,
    },
    {
      label: "Replaced, 30 days",
      value: num(stats.last_30_days.replaced),
      note: `${num(stats.last_30_days.refunded)} refunded`,
      icon: CheckCircle2,
    },
    {
      label: "Declined, 30 days",
      value: num(stats.last_30_days.rejected),
      note: "customer was told why",
      icon: Ban,
    },
  ]
  return <StatCards items={items} />
}
