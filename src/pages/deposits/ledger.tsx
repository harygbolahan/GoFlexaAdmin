import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Loader2,
  Scale,
  X,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { ApproxLocal } from "@/components/approx-local"
import { CustomerCell } from "@/components/customer-cell"
import { Button } from "@/components/ui/button"
import { Badge, Input, Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  usePerPage,
  type Column,
} from "@/components/ui/data-table"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatCards } from "@/components/ui/stat-cards"
import { useToast } from "@/components/ui/toast"
import { humanize, VERTICALS } from "@/data/common"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import type { ApiMoney } from "@/lib/api/dashboard"
import {
  ledgerSourceLink,
  listLedger,
  type LedgerFilters,
  type LedgerSort,
  type PlatformLedgerEntry,
} from "@/lib/api/ledger"
import { LEDGER_TYPES } from "@/lib/api/users"
import { downloadCsv, EXPORT_CAP, fetchAllPages } from "@/lib/csv"
import { dateTime, money, num, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const SORTS: { value: LedgerSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount_high", label: "Largest amount" },
  { value: "amount_low", label: "Smallest amount" },
]

const TYPE_GROUPS: { key: string; label: string; types: string }[] = [
  { key: "money_in", label: "Funding (deposits)", types: "deposit" },
  {
    key: "spending",
    label: "Purchases and upgrades",
    types: "purchase,upgrade",
  },
  { key: "refunds", label: "Refunds", types: "refund" },
  { key: "staff", label: "Staff adjustments", types: "adjustment" },
  { key: "rewards", label: "Bonuses and referrals", types: "bonus,referral" },
]

const signed = (m: ApiMoney) => {
  const n = Number(m.amount)
  return `${n >= 0 ? "+" : "−"}${usd(Math.abs(n))}`
}

/**
 * Every wallet movement on the platform, BitraHQ's "All transactions".
 * Entries never change: to correct one, refund the order or adjust the
 * customer's wallet (both are linked from here).
 */
export function LedgerPage() {
  usePageTitle("Transactions")
  const [perPage, setPerPage] = usePerPage()
  const { isAdmin } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const type = params.get("type") ?? "all"
  const direction = params.get("direction") ?? "all"
  const vertical = params.get("vertical") ?? "all"
  const from = params.get("from") ?? ""
  const to = params.get("to") ?? ""
  const user = Number(params.get("user")) || undefined
  const sort = (params.get("sort") ?? "newest") as LedgerSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<PlatformLedgerEntry[]>([])
  const [meta, setMeta] = React.useState<
    | (PageMeta & {
        totals?: { money_in: ApiMoney; money_out: ApiMoney; net: ApiMoney }
      })
    | null
  >(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [exporting, setExporting] = React.useState(false)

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

  const typeQuery =
    type === "all"
      ? undefined
      : (TYPE_GROUPS.find((g) => g.key === type)?.types ?? type)

  const filters: LedgerFilters = {
    q: q || undefined,
    type: typeQuery,
    direction:
      direction === "all" ? undefined : (direction as "credit" | "debit"),
    vertical: vertical === "all" ? undefined : vertical,
    user,
    from: from || undefined,
    to: to || undefined,
    sort: sort === "newest" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    listLedger(JSON.parse(requestKey) as LedgerFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load transactions."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const exportCsv = async () => {
    setExporting(true)
    try {
      const { rows: all, truncated } = await fetchAllPages((p, n) =>
        listLedger({ ...filters, page: p, per_page: n })
      )
      downloadCsv(
        "transactions.csv",
        [
          "id",
          "date",
          "username",
          "email",
          "type",
          "service",
          "amount",
          "balance_after",
          "currency",
          "description",
          "reference",
          "source",
        ],
        all.map((e) => [
          e.id,
          e.created_at,
          e.user?.username ?? "",
          e.user?.email ?? "",
          e.type,
          e.vertical ?? "",
          e.amount.amount,
          e.balance_after.amount,
          e.amount.currency,
          e.description ?? "",
          e.reference,
          e.source_id ?? "",
        ])
      )
      toast.success(
        "Export ready",
        truncated
          ? `The first ${num(EXPORT_CAP)} entries were saved. Narrow the filters to export the rest.`
          : `${num(all.length)} entr${all.length === 1 ? "y" : "ies"} saved to transactions.csv.`
      )
    } catch (err) {
      toast.error("Export failed", errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const columns: Column<PlatformLedgerEntry>[] = [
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
      id: "customer",
      header: "Customer",
      cell: (e) => <CustomerCell user={e.user} userId={e.user_id} />,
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
      cell: (e) => {
        const link = ledgerSourceLink(e)
        return (
          <div className="min-w-0">
            <p className="max-w-80 truncate">
              {link ? (
                <Link to={link} className="hover:text-primary hover:underline">
                  {e.description ?? "—"}
                </Link>
              ) : (
                (e.description ?? "—")
              )}
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              {e.reference}
            </p>
          </div>
        )
      },
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      serverSort: "amount_high",
      cell: (e) => (
        <div className="whitespace-nowrap tabular-nums">
          <span
            className={cn(
              "font-medium",
              Number(e.amount.amount) >= 0 ? "text-success" : "text-foreground"
            )}
          >
            {signed(e.amount)}
          </span>
          {e.original_amount ? (
            <span className="block text-[11px] text-muted-foreground">
              {money(
                Number(e.original_amount.amount),
                e.original_amount.currency
              )}{" "}
              paid
            </span>
          ) : (
            <ApproxLocal
              usd={Math.abs(Number(e.amount.amount))}
              className="block text-[11px] text-muted-foreground"
            />
          )}
        </div>
      ),
    },
    {
      id: "balance",
      header: "Balance after",
      align: "right",
      cell: (e) => (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
          {usd(Number(e.balance_after.amount))}
        </span>
      ),
    },
  ]

  const filtering =
    q !== "" ||
    type !== "all" ||
    direction !== "all" ||
    vertical !== "all" ||
    from !== "" ||
    to !== "" ||
    user !== undefined ||
    sort !== "newest"

  const totals = meta?.totals

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Every wallet movement: deposits, purchases, refunds, adjustments and rewards. Entries never change; to fix one, refund the order or adjust the customer's wallet."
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

      {isAdmin && totals && (
        <StatCards
          items={[
            {
              label: "Money in",
              value: usd(Number(totals.money_in.amount)),
              usd: Number(totals.money_in.amount),
              note: "Credits in this view",
              icon: ArrowDownLeft,
            },
            {
              label: "Money out",
              value: usd(Math.abs(Number(totals.money_out.amount))),
              usd: Math.abs(Number(totals.money_out.amount)),
              note: "Debits in this view",
              icon: ArrowUpRight,
            },
            {
              label: "Net",
              value: signed(totals.net),
              usd: Math.abs(Number(totals.net.amount)),
              note: `${num(meta?.total ?? 0)} entries`,
              icon: Scale,
            },
          ]}
        />
      )}

      {error && (
        <Notice tone="danger" title="Couldn't load transactions">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(e) => e.id}
        minWidth={980}
        caption="Transactions"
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
        mobileCard={(e) => (
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {e.description ?? humanize(e.type)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dateTime(e.created_at)}
                </p>
              </div>
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  Number(e.amount.amount) >= 0 && "text-success"
                )}
              >
                {signed(e.amount)}
              </span>
            </div>
            <CustomerCell user={e.user} userId={e.user_id} />
          </div>
        )}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Customer, reference or description"
            />
            <Select
              aria-label="Filter by type"
              value={type}
              onChange={(e) => setParam("type", e.target.value)}
              className="w-full sm:w-52"
            >
              <option value="all">All types</option>
              <optgroup label="Groups">
                {TYPE_GROUPS.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="One type">
                {LEDGER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </optgroup>
            </Select>
            <Select
              aria-label="Money in or out"
              value={direction}
              onChange={(e) => setParam("direction", e.target.value)}
              className="w-full sm:w-36"
            >
              <option value="all">In and out</option>
              <option value="credit">Money in</option>
              <option value="debit">Money out</option>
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
            <Input
              type="date"
              aria-label="From date"
              value={from}
              max={to || undefined}
              onChange={(e) => setParam("from", e.target.value, "")}
              className="w-full sm:w-40"
            />
            <Input
              type="date"
              aria-label="To date"
              value={to}
              min={from || undefined}
              onChange={(e) => setParam("to", e.target.value, "")}
              className="w-full sm:w-40"
            />
            <Select
              aria-label="Sort transactions"
              value={sort}
              onChange={(e) => setParam("sort", e.target.value, "newest")}
              className="w-full sm:w-44"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            {filtering && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("")
                  setParams({}, { replace: true })
                }}
              >
                <X /> Clear
              </Button>
            )}
          </>
        }
        empty={{
          title: filtering ? "No transactions match" : "No transactions yet",
          description: filtering ? "Try other filters." : undefined,
        }}
      />
    </div>
  )
}
