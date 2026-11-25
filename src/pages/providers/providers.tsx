import * as React from "react"
import { Link } from "react-router-dom"
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, Select, Switch } from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage } from "@/lib/api/client"
import { getSupplierBalances, type SupplierBalance } from "@/lib/api/dashboard"
import type { OrderVertical } from "@/lib/api/orders"
import {
  keysLink,
  listAdminProviders,
  openOrdersLink,
  listSupplierCalls,
  syncNumberCatalog,
  type SupplierCall,
  updateProvider,
  type AdminProvider,
} from "@/lib/api/providers"
import { VERTICALS, verticalLabel } from "@/data/common"
import { dateTime, fullDateTime, money, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const vLabel = (v: OrderVertical) => verticalLabel(v)

export function ProvidersPage() {
  usePageTitle("Suppliers")
  const toast = useToast()
  const confirm = useConfirm()

  const [rows, setRows] = React.useState<AdminProvider[] | null>(null)
  const [balances, setBalances] = React.useState<
    Record<number, SupplierBalance>
  >({})
  const [balanceError, setBalanceError] = React.useState<string | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [vertical, setVertical] = React.useState<"all" | OrderVertical>("all")
  const [busy, setBusy] = React.useState<
    Record<number, "toggle" | "balance" | "sync">
  >({})
  const [syncingAll, setSyncingAll] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((list) => {
        setRows(list)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    getSupplierBalances(ctrl.signal)
      .then((b) => {
        setBalances(
          Object.fromEntries(b.suppliers.map((s) => [s.provider_id, s]))
        )
        setBalanceError(null)
      })
      .catch(
        (err) => !ctrl.signal.aborted && setBalanceError(errorMessage(err))
      )
    return () => ctrl.abort()
  }, [version])

  const replace = (p: AdminProvider) =>
    setRows((list) => list?.map((r) => (r.id === p.id ? p : r)) ?? list)
  const setBusyFor = (id: number, what?: "toggle" | "balance" | "sync") =>
    setBusy((b) => {
      const next = { ...b }
      if (what) next[id] = what
      else delete next[id]
      return next
    })

  const toggle = async (p: AdminProvider, on: boolean) => {
    if (!rows) return
    if (on && !p.is_configured) {
      const ok = await confirm({
        title: `Turn on ${p.slug} without keys?`,
        description:
          "Its API keys are not set, so it can't sell anything yet. Customers won't see it until the keys are saved.",
        confirmLabel: "Turn on anyway",
        tone: "warning",
      })
      if (!ok) return
    }
    if (!on) {
      const othersOn = rows.filter(
        (r) => r.vertical === p.vertical && r.id !== p.id && r.is_enabled
      ).length
      const ok = await confirm({
        title: `Turn off ${p.slug}?`,
        description: (
          <div className="space-y-2">
            <p>It stops taking new orders right away.</p>
            {p.open_orders_count > 0 && (
              <p>
                Its {p.open_orders_count} open order
                {p.open_orders_count > 1 ? "s are" : " is"} still checked with
                the supplier until they finish.
              </p>
            )}
            {othersOn === 0 && (
              <p className="font-medium text-destructive">
                It is the only {vLabel(p.vertical)} supplier switched on, so
                customers can't buy {vLabel(p.vertical)} until another one is
                turned on.
              </p>
            )}
          </div>
        ),
        confirmLabel: "Turn off",
        tone: othersOn === 0 ? "danger" : "warning",
      })
      if (!ok) return
    }

    replace({ ...p, is_enabled: on })
    setBusyFor(p.id, "toggle")
    try {
      replace(await updateProvider(p.id, { is_enabled: on }))
      toast.success(
        on ? "Supplier turned on" : "Supplier turned off",
        `${p.slug} is ${on ? "now" : "no longer"} used for new orders.`
      )
    } catch (err) {
      replace(p)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusyFor(p.id)
    }
  }

  const [callsFor, setCallsFor] = React.useState<AdminProvider | null>(null)

  const syncAll = async () => {
    setSyncingAll(true)
    try {
      await syncNumberCatalog()
      toast.success(
        "Sync queued",
        "Every number server's services and prices update within a minute. Servers without keys are skipped."
      )
    } catch (err) {
      toast.error("Couldn't queue the sync", errorMessage(err))
    } finally {
      setSyncingAll(false)
    }
  }

  if (!rows) {
    return (
      <div className="space-y-6">
        <PageHeader title="Suppliers" />
        {error ? (
          <Notice tone="danger" title="Couldn't load suppliers">
            {errorMessage(error)}{" "}
            <button
              type="button"
              onClick={() => setVersion((v) => v + 1)}
              className="font-medium text-primary hover:underline"
            >
              Try again
            </button>
          </Notice>
        ) : (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        )}
      </div>
    )
  }

  const visible = rows.filter(
    (p) => vertical === "all" || p.vertical === vertical
  )
  const low = rows.filter(
    (p) => p.is_enabled && balances[p.id]?.status === "low"
  )
  const unkeyed = rows.filter((p) => p.is_enabled && !p.is_configured)

  const columns: Column<AdminProvider>[] = [
    {
      id: "supplier",
      header: "Supplier",
      sortValue: (p) => p.slug,
      cell: (p) => (
        <div>
          <p className="font-medium">{p.slug}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {p.adapter}
          </p>
        </div>
      ),
    },
    {
      id: "vertical",
      header: "Service",
      sortValue: (p) =>
        `${p.vertical}:${String(p.display_order).padStart(5, "0")}`,
      cell: (p) => vLabel(p.vertical),
    },
    {
      id: "label",
      header: "Shown to customers as",
      sortValue: (p) => p.label,
      cell: (p) => <span className="font-medium">{p.label}</span>,
    },
    {
      id: "keys",
      header: "Keys",
      sortValue: (p) => (p.is_configured ? 1 : 0),
      cell: (p) =>
        p.is_configured ? (
          <Badge tone="success" dot>
            Set
          </Badge>
        ) : (
          <Link to={keysLink(p)} title="Set the keys">
            <Badge tone="warning" dot>
              Missing
            </Badge>
          </Link>
        ),
    },
    {
      id: "enabled",
      header: "Enabled",
      sortValue: (p) => (p.is_enabled ? 1 : 0),
      cell: (p) => (
        <Switch
          label={`Turn ${p.slug} ${p.is_enabled ? "off" : "on"}`}
          checked={p.is_enabled}
          disabled={busy[p.id] === "toggle"}
          onCheckedChange={(v) => toggle(p, v)}
        />
      ),
    },
    {
      id: "open",
      header: "Open orders",
      align: "right",
      sortValue: (p) => p.open_orders_count,
      cell: (p) =>
        p.open_orders_count > 0 ? (
          <Link
            to={openOrdersLink(p)}
            className="font-medium text-primary tabular-nums hover:underline"
          >
            {p.open_orders_count}
          </Link>
        ) : (
          <span className="text-muted-foreground tabular-nums">0</span>
        ),
    },
    {
      id: "calls",
      header: "Calls (24h)",
      align: "right",
      sortValue: (p) => p.failed_calls_24h ?? 0,
      cell: (p) => (
        <button
          type="button"
          onClick={() => setCallsFor(p)}
          className="text-right tabular-nums hover:underline"
          title={
            p.last_call_at
              ? `Last call ${fullDateTime(p.last_call_at)}`
              : "No calls logged yet"
          }
        >
          {p.calls_24h ?? 0}
          {(p.failed_calls_24h ?? 0) > 0 && (
            <span className="ml-1.5 font-medium text-destructive">
              · {p.failed_calls_24h} failed
            </span>
          )}
        </button>
      ),
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      sortValue: (p) => Number(balances[p.id]?.balance_usd?.amount ?? -1),
      cell: (p) => (
        <BalanceCell
          provider={p}
          reading={balances[p.id]}
          checking={busy[p.id] === "balance"}
        />
      ),
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (p) => p.display_order,
      cell: (p) => (
        <span className="text-muted-foreground tabular-nums">
          {p.display_order}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Every provider behind the catalogue. Customers only ever see the label, never the supplier's name."
        actions={
          <Button variant="outline" disabled={syncingAll} onClick={syncAll}>
            {syncingAll ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Sync number catalogue
          </Button>
        }
      />

      {low.length > 0 && (
        <Notice
          tone="warning"
          title={`${low.length} supplier${low.length > 1 ? "s are" : " is"} running low`}
        >
          {low
            .map((p) => {
              const b = balances[p.id]
              const usd = b?.balance_usd
                ? money(Number(b.balance_usd.amount), "USD")
                : "?"
              return `${p.label} (${p.slug}, ${usd})`
            })
            .join(", ")}
          . Orders may fail once the balance runs out. Top up with the supplier.
        </Notice>
      )}

      {unkeyed.length > 0 && (
        <Notice tone="warning" title="Switched on without keys">
          {unkeyed.map((p, i) => (
            <React.Fragment key={p.id}>
              {i > 0 && ", "}
              <Link
                to={keysLink(p)}
                className="font-medium text-primary hover:underline"
              >
                {p.slug}
              </Link>
            </React.Fragment>
          ))}{" "}
          can't sell until their API keys are set.
        </Notice>
      )}

      {balanceError && (
        <Notice tone="info" title="Balances didn't load">
          {balanceError} Open a supplier and use "Test connection" to read one
          directly.
        </Notice>
      )}

      <DataTable
        rows={visible}
        columns={columns}
        getKey={(p) => p.id}
        rowHref={(p) => `/providers/${p.id}`}
        pageSize={20}
        initialSort={{ id: "vertical", dir: "asc" }}
        minWidth={1000}
        caption="Suppliers"
        toolbar={
          <Select
            aria-label="Filter by service"
            value={vertical}
            onChange={(e) =>
              setVertical(e.target.value as "all" | OrderVertical)
            }
            className="w-52"
          >
            <option value="all">All services</option>
            {VERTICALS.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        actions={(p) => (
          <Link
            to={`/providers/${p.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Actions
          </Link>
        )}
      />

      <CallLogDialog provider={callsFor} onClose={() => setCallsFor(null)} />
    </div>
  )
}

export function BalanceCell({
  provider: p,
  reading,
  checking,
}: {
  provider: AdminProvider
  reading?: SupplierBalance
  checking: boolean
}) {
  if (checking) {
    return (
      <Loader2 className="ml-auto size-4 animate-spin text-muted-foreground" />
    )
  }
  if (!reading) {
    return (
      <span className="text-[13px] text-muted-foreground">
        {p.is_enabled ? "Not read yet" : "Not checked"}
      </span>
    )
  }
  if (!reading.balance) {
    return (
      <span
        className="text-[13px] text-muted-foreground"
        title={reading.error ?? undefined}
      >
        Unavailable
        <span className="block text-[11px]">{timeAgo(reading.checked_at)}</span>
      </span>
    )
  }
  const isLow = reading.status === "low"
  const notUsd = reading.balance.currency !== "USD"
  return (
    <div title={`Checked ${fullDateTime(reading.checked_at)}`}>
      <p
        className={cn("font-medium tabular-nums", isLow && "text-destructive")}
      >
        {isLow && <AlertTriangle className="mr-1 inline size-3.5" />}
        {money(Number(reading.balance.amount), reading.balance.currency)}
      </p>
      <p className="text-[11px] text-muted-foreground">
        {notUsd &&
          (reading.balance_usd
            ? `≈ ${money(Number(reading.balance_usd.amount), "USD")} · `
            : "No FX rate · ")}
        {dateTime(reading.checked_at)}
      </p>
    </div>
  )
}

/** The last calls made to one supplier: method, path, status and time taken. */
function CallLogDialog({
  provider,
  onClose,
}: {
  provider: AdminProvider | null
  onClose: () => void
}) {
  return (
    <Modal
      open={provider !== null}
      onOpenChange={(o) => !o && onClose()}
      title={`Call log · ${provider?.slug ?? ""}`}
      description="Every call to this supplier, newest first. Query strings and bodies are never stored."
      size="lg"
    >
      {provider && <CallLogPanel providerId={provider.id} />}
    </Modal>
  )
}

/** The call log itself, with its filter and paging. Used in the dialog and on the supplier page. */
export function CallLogPanel({
  providerId,
  maxHeight = "55vh",
}: {
  providerId: number
  maxHeight?: string
}) {
  const [show, setShow] = React.useState<"all" | "failed">("all")
  const [page, setPage] = React.useState(1)
  const [rows, setRows] = React.useState<SupplierCall[] | null>(null)
  const [meta, setMeta] = React.useState<{
    last_page: number
    total: number
    logging?: boolean
    keep_days?: number
  } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null)
  const key = `${providerId}:${show}:${page}`

  React.useEffect(() => {
    const ctrl = new AbortController()
    listSupplierCalls(providerId, { show, page, per_page: 50 }, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
      .finally(
        () =>
          !ctrl.signal.aborted && setLoadedKey(`${providerId}:${show}:${page}`)
      )
    return () => ctrl.abort()
  }, [providerId, show, page])
  const shown = loadedKey === key ? rows : null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Which calls"
          value={show}
          onChange={(e) => {
            setShow(e.target.value as "all" | "failed")
            setPage(1)
          }}
          className="w-44"
        >
          <option value="all">All calls</option>
          <option value="failed">Failed only</option>
        </Select>
        <span className="text-xs text-muted-foreground">
          {meta ? `${meta.total} call${meta.total === 1 ? "" : "s"}` : ""}
          {meta?.logging === false
            ? " · Logging is off (Settings → Orders)"
            : meta?.keep_days
              ? ` · kept ${meta.keep_days} days`
              : ""}
        </span>
      </div>
      {error && (
        <Notice tone="danger" title="Couldn't load the log">
          {error}
        </Notice>
      )}
      {shown === null && !error ? (
        <div className="flex justify-center py-8">
          <Loader2 className="size-5 animate-spin text-primary" />
        </div>
      ) : shown && shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No calls logged.
        </p>
      ) : (
        <ul
          style={{ maxHeight }}
          className="divide-y overflow-y-auto rounded-lg border text-sm"
        >
          {shown?.map((c) => (
            <li key={c.id} className="space-y-0.5 px-3 py-2">
              <div className="flex items-center gap-2">
                <Badge tone={c.ok ? "success" : "danger"}>
                  {c.status ?? "No answer"}
                </Badge>
                <span className="font-mono text-xs">{c.method}</span>
                <span
                  className="min-w-0 flex-1 truncate font-mono text-xs"
                  title={`${c.host}${c.path}`}
                >
                  {c.path}
                </span>
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {c.duration_ms !== null ? `${c.duration_ms} ms · ` : ""}
                  {timeAgo(c.created_at)}
                </span>
              </div>
              {c.error && (
                <p className="text-xs break-words text-destructive">
                  {c.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {meta && meta.last_page > 1 && (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Newer
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= meta.last_page}
            onClick={() => setPage((p) => p + 1)}
          >
            Older
          </Button>
        </div>
      )}
    </div>
  )
}
