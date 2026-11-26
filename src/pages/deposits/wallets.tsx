import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Loader2,
  Scale,
  Wallet,
  X,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { CustomerCell } from "@/components/customer-cell"
import { Button, buttonVariants } from "@/components/ui/button"
import { Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { useToast } from "@/components/ui/toast"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import {
  getWalletStats,
  listWallets,
  reconcileWallets,
  type AdminWallet,
  type ReconcileReport,
  type WalletFilters,
  type WalletSort,
  type WalletStats,
} from "@/lib/api/finance"
import { dateTime, money, num, usd4 } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const SORTS: { value: WalletSort; label: string }[] = [
  { value: "balance", label: "Highest balance" },
  { value: "last_movement", label: "Last movement" },
  { value: "newest", label: "Newest wallet" },
]

const fmt = (m: { amount: string; currency: string } | null | undefined) =>
  m ? money(Number(m.amount), m.currency) : "—"

/* ---------------------------------- Stats --------------------------------- */

function WalletStatCards() {
  const { isAdmin } = useAuth()
  const [stats, setStats] = React.useState<WalletStats | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    if (!isAdmin) return
    const ctrl = new AbortController()
    getWalletStats(ctrl.signal)
      .then(setStats)
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [isAdmin])

  if (!isAdmin || failed) return null

  const flow = (type: string) =>
    Number(stats?.last_30_days[type]?.total.amount ?? 0)
  const moneyIn = flow("deposit") + flow("bonus") + flow("referral")
  const spent =
    -(flow("purchase") + flow("upgrade") + flow("fee")) - flow("refund")

  const items: StatCardItem[] | null = stats && [
    {
      label: "Held for customers",
      value: fmt(stats.total_balance),
      usd: Number(stats.total_balance.amount),
      note: "what you owe if everyone cashed out",
      icon: Wallet,
    },
    {
      label: "Funded wallets",
      value: num(stats.funded_wallets),
      note: `of ${num(stats.wallets)} wallet${stats.wallets === 1 ? "" : "s"}`,
      icon: Scale,
    },
    {
      label: "In, 30 days",
      value: money(moneyIn, stats.total_balance.currency),
      usd: moneyIn,
      note: `deposits ${money(flow("deposit"), "USD")} · bonuses and referrals`,
      icon: ArrowDownLeft,
    },
    {
      label: "Spent, 30 days",
      value: money(spent, stats.total_balance.currency),
      usd: spent,
      note: `purchases and upgrades, net of ${money(flow("refund"), "USD")} refunds`,
      icon: ArrowUpRight,
    },
  ]
  return <StatCards items={items} />
}

/* ---------------------------------- Page ----------------------------------- */

export function WalletsPage() {
  usePageTitle("Wallets")
  const [perPage, setPerPage] = usePerPage()
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const funded = params.get("funded") === "1"
  const sort = (params.get("sort") ?? "balance") as WalletSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminWallet[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [report, setReport] = React.useState<ReconcileReport | null>(null)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "") =>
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
    const id = window.setTimeout(() => setParam("q", search.trim()), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  const filters: WalletFilters = {
    q: q || undefined,
    funded: funded ? 1 : undefined,
    sort: sort === "balance" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    listWallets(JSON.parse(requestKey) as WalletFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load wallets."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const columns: Column<AdminWallet>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: (w) => <CustomerCell user={w.user} userId={w.user_id} />,
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      cell: (w) => (
        <span className="font-semibold tabular-nums">{fmt(w.balance)}</span>
      ),
    },
    {
      id: "limit",
      header: "Daily limit",
      align: "right",
      cell: (w) => <DailyLimit wallet={w} />,
    },
    {
      id: "spent",
      header: "Spent today",
      align: "right",
      cell: (w) => (
        <span className="text-muted-foreground tabular-nums">
          {fmt(w.spent_today)}
        </span>
      ),
    },
    {
      id: "entries",
      header: "Entries",
      align: "right",
      cell: (w) => (
        <span className="text-muted-foreground tabular-nums">
          {num(w.entries_count ?? 0)}
        </span>
      ),
    },
    {
      id: "last",
      header: "Last movement",
      serverSort: "last_movement",
      cell: (w) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {w.last_movement_at ? dateTime(w.last_movement_at) : "Never"}
        </span>
      ),
    },
  ]

  const filtersActive = q !== "" || funded || sort !== "balance"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallets"
        description="Customer balances, built from an append-only ledger. Staff accounts are left out."
        actions={isAdmin ? <ReconcileButton onDone={setReport} /> : undefined}
      />

      <WalletStatCards />

      {error && (
        <Notice tone="danger" title="Couldn't load wallets">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(w) => w.id}
        rowHref={(w) => `/users/${w.user_id}/wallet`}
        minWidth={980}
        caption="Wallets"
        empty={{
          title: filtersActive ? "No wallets match" : "No wallets yet",
          description: filtersActive
            ? "Try a different search or clear the filters."
            : "A wallet is created the first time a customer funds or spends.",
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
          sort: sort === "balance" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "balance", "balance"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, username or email"
            />
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:items-center">
              <Select
                aria-label="Which wallets"
                value={funded ? "1" : ""}
                onChange={(e) => setParam("funded", e.target.value)}
                className="w-full sm:w-40"
              >
                <option value="">All wallets</option>
                <option value="1">Funded only</option>
              </Select>
              <Select
                aria-label="Sort wallets"
                value={sort}
                onChange={(e) => setParam("sort", e.target.value, "balance")}
                className="w-full sm:w-44"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
              {filtersActive && (
                <Button
                  variant="outline"
                  className="col-span-2 w-full sm:w-auto"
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
        actions={(w) => <RowActions wallet={w} />}
        mobileCard={(w) => <WalletCard wallet={w} />}
      />

      <ReconcileResult report={report} onClose={() => setReport(null)} />
    </div>
  )
}

function DailyLimit({ wallet }: { wallet: AdminWallet }) {
  if (!wallet.daily_limit)
    return <span className="text-muted-foreground">No limit</span>
  return (
    <span className="tabular-nums">
      {fmt(wallet.daily_limit)}
      <span className="ml-1.5 text-xs text-muted-foreground">
        {wallet.own_daily_limit ? "own" : "global"}
      </span>
    </span>
  )
}

function RowActions({
  wallet,
  stretch = false,
}: {
  wallet: AdminWallet
  stretch?: boolean
}) {
  return (
    <Link
      to={`/users/${wallet.user_id}/wallet`}
      className={cn(
        buttonVariants({ variant: "outline", size: stretch ? "sm" : "xs" }),
        stretch && "w-full"
      )}
      aria-label={`Ledger of ${wallet.user?.username ?? `user ${wallet.user_id}`}`}
    >
      <BookOpen /> Ledger
    </Link>
  )
}

function WalletCard({ wallet }: { wallet: AdminWallet }) {
  const facts: [string, React.ReactNode][] = [
    ["Balance", fmt(wallet.balance)],
    ["Daily limit", <DailyLimit key="l" wallet={wallet} />],
    ["Spent today", fmt(wallet.spent_today)],
    [
      "Last movement",
      wallet.last_movement_at ? dateTime(wallet.last_movement_at) : "Never",
    ],
  ]
  return (
    <div className="space-y-3">
      <CustomerCell user={wallet.user} userId={wallet.user_id} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/40 p-3 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <RowActions wallet={wallet} stretch />
    </div>
  )
}

/* ------------------------------- Reconcile --------------------------------- */

function ReconcileButton({ onDone }: { onDone: (r: ReconcileReport) => void }) {
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          onDone(await reconcileWallets())
        } catch (err) {
          toast.error("Couldn't reconcile", errorMessage(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Scale />}
      Reconcile wallets
    </Button>
  )
}

function ReconcileResult({
  report,
  onClose,
}: {
  report: ReconcileReport | null
  onClose: () => void
}) {
  const clean = report?.mismatched === 0
  return (
    <Modal
      open={report !== null}
      onOpenChange={(o) => !o && onClose()}
      title={
        clean ? "Every wallet matches its ledger" : "Some wallets don't match"
      }
      description={
        report
          ? `${num(report.checked)} wallet${report.checked === 1 ? "" : "s"} checked. Nothing was changed.`
          : undefined
      }
      tone={clean ? "success" : "danger"}
      size={clean ? "sm" : "md"}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      {report &&
        (clean ? (
          <p className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success" />
            Each stored balance equals the sum of its ledger and the last
            entry's balance after.
          </p>
        ) : (
          <div className="space-y-3 pb-2">
            <p className="text-sm text-muted-foreground">
              A mismatch means a balance changed outside the ledger. Don't
              adjust it away: find out why first. The nightly check (03:00)
              reports the same in the logs.
            </p>
            <ul className="divide-y rounded-lg border">
              {report.mismatches.map((m) => (
                <li key={m.wallet_id} className="space-y-1 p-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/users/${m.user_id}/wallet`}
                      onClick={onClose}
                      className="font-medium text-primary hover:underline"
                    >
                      User #{m.user_id} · wallet #{m.wallet_id}
                    </Link>
                    <span className="font-semibold text-destructive tabular-nums">
                      {usd4(Number(m.difference))}
                    </span>
                  </div>
                  <p className="text-muted-foreground tabular-nums">
                    Stored {usd4(Number(m.balance))} · ledger sum{" "}
                    {usd4(Number(m.ledger_sum))} · last balance after{" "}
                    {m.last_balance_after === null
                      ? "—"
                      : usd4(Number(m.last_balance_after))}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </Modal>
  )
}
