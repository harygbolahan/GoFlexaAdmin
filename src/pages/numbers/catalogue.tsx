import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { EyeOff, Eye, Loader2, RefreshCw, X } from "lucide-react"
import { OverrideCell } from "@/components/pricing/override-cell"
import { Button } from "@/components/ui/button"
import { Badge, Select, Switch } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import {
  DataTable,
  SearchBox,
  usePerPage,
  type Column,
} from "@/components/ui/data-table"
import { Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import {
  bulkNumberHidden,
  listNumberCountries,
  listNumberServices,
  setNumberHidden,
  type AdminNumberService,
  type NumberFilters,
  type NumberSort,
  type NumberState,
} from "@/lib/api/numbers"
import {
  listAdminProviders,
  syncNumberCatalog,
  type AdminProvider,
} from "@/lib/api/providers"
import { dateTime, money, num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"

const STATES: { value: NumberState; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "sellable", label: "On sale" },
  { value: "hidden", label: "Hidden by you" },
  { value: "inactive", label: "Not offered by the supplier" },
]

const SORTS: { value: NumberSort; label: string }[] = [
  { value: "name", label: "Service A–Z" },
  { value: "country", label: "Country A–Z" },
  { value: "cost_low", label: "Cheapest first" },
  { value: "cost_high", label: "Dearest first" },
  { value: "stock_low", label: "Lowest stock" },
]

const fmt = (m: { amount: string; currency: string } | null) =>
  m ? money(Number(m.amount), m.currency) : "—"

/**
 * Every number service the servers sell, per country. Hide a service or a
 * country you don't want to sell (one that keeps failing, say); hidden rows
 * stay hidden through catalogue syncs. Prices follow Pricing.
 */
export function NumberCataloguePage() {
  usePageTitle("Numbers catalogue")
  const toast = useToast()
  const confirm = useConfirm()
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()

  const provider = params.get("provider") ?? "all"
  const type = params.get("type") ?? "all"
  const country = params.get("country") ?? "all"
  const state = (params.get("state") ?? "all") as NumberState
  const sort = (params.get("sort") ?? "name") as NumberSort
  const q = params.get("q") ?? ""
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminNumberService[]>([])
  const [meta, setMeta] = React.useState<
    (PageMeta & { hidden_total?: number }) | null
  >(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const [servers, setServers] = React.useState<AdminProvider[]>([])
  const [countries, setCountries] = React.useState<
    { code: string; name: string }[]
  >([])
  const [selected, setSelected] = React.useState<Set<string | number>>(
    new Set()
  )
  const [busy, setBusy] = React.useState(false)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          if (key === "provider") next.delete("country")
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

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((all) => setServers(all.filter((p) => p.vertical === "numbers")))
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    listNumberCountries(
      provider === "all" ? undefined : Number(provider),
      ctrl.signal
    )
      .then(setCountries)
      .catch(() => {})
    return () => ctrl.abort()
  }, [provider])

  const filter: Omit<NumberFilters, "page" | "per_page" | "sort"> = {
    provider: provider === "all" ? undefined : Number(provider),
    type: type === "all" ? undefined : (type as NumberFilters["type"]),
    country: country === "all" ? undefined : country,
    q: q || undefined,
    state: state === "all" ? undefined : state,
  }
  const filters: NumberFilters = {
    ...filter,
    sort: sort === "name" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== `${requestKey}:${tick}`

  React.useEffect(() => {
    const ctrl = new AbortController()
    listNumberServices(JSON.parse(requestKey) as NumberFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch(
        (err) =>
          !ctrl.signal.aborted &&
          setError(errorMessage(err, "Couldn't load the catalogue."))
      )
      .finally(
        () => !ctrl.signal.aborted && setSettledKey(`${requestKey}:${tick}`)
      )
    return () => ctrl.abort()
  }, [requestKey, tick])

  const reload = () => setTick((t) => t + 1)

  const toggle = async (row: AdminNumberService, hidden: boolean) => {
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, hidden } : r)))
    try {
      await setNumberHidden(row.id, hidden)
      toast.success(
        hidden ? "Hidden from customers" : "Back on sale",
        `${row.name}${row.country_name ? ` · ${row.country_name}` : ""}`
      )
    } catch (err) {
      setRows((rs) =>
        rs.map((r) => (r.id === row.id ? { ...r, hidden: !hidden } : r))
      )
      toast.error("Couldn't change it", errorMessage(err))
    }
  }

  const bulk = async (hidden: boolean, everything: boolean) => {
    const total = meta?.total ?? 0
    if (everything) {
      const ok = await confirm({
        title: `${hidden ? "Hide" : "Show"} all ${num(total)} matching?`,
        description: `Every row that matches the current filters (up to 5,000) is ${hidden ? "hidden from customers" : "put back on sale"}.`,
        confirmLabel: hidden ? "Hide them" : "Show them",
        tone: hidden ? "danger" : "default",
      })
      if (!ok) return
    }
    setBusy(true)
    try {
      const res = await bulkNumberHidden(
        hidden,
        everything ? { filter } : { ids: [...selected].map(Number) }
      )
      toast.success(
        `${num(res.changed)} changed`,
        hidden ? "Hidden from customers." : "Back on sale."
      )
      setSelected(new Set())
      reload()
    } catch (err) {
      toast.error("Couldn't change them", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const sync = async () => {
    try {
      await syncNumberCatalog(
        provider === "all"
          ? undefined
          : servers.find((s) => String(s.id) === provider)?.slug
      )
      toast.success(
        "Sync queued",
        "New prices and services arrive within a minute or two."
      )
    } catch (err) {
      toast.error("Couldn't start a sync", errorMessage(err))
    }
  }

  const columns: Column<AdminNumberService>[] = [
    {
      id: "service",
      header: "Service",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{r.name}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {r.service_code}
            {r.type === "rental" && " · rental"}
            {r.operator && ` · ${r.operator}`}
          </p>
        </div>
      ),
    },
    {
      id: "country",
      header: "Country",
      cell: (r) =>
        r.country_name ?? <span className="text-muted-foreground">Any</span>,
    },
    {
      id: "server",
      header: "Server",
      cell: (r) => (
        <div>
          <p>{r.provider.label}</p>
          <p className="text-xs text-muted-foreground">{r.provider.slug}</p>
        </div>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      cell: (r) => <span className="tabular-nums">{fmt(r.cost_usd)}</span>,
    },
    {
      id: "price",
      header: "End-user price",
      align: "right",
      cell: (r) => (
        <span className="font-medium tabular-nums">
          {r.end_user_price ? fmt(r.end_user_price) : "Live"}
        </span>
      ),
    },
    {
      id: "markup",
      header: "Markup",
      cell: (r) => (
        <OverrideCell
          vertical="numbers"
          serviceKey={r.service_key}
          overrides={r.overrides}
        />
      ),
    },
    {
      id: "stock",
      header: "Stock",
      align: "right",
      cell: (r) =>
        r.stock === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums">{num(r.stock)}</span>
        ),
    },
    {
      id: "state",
      header: "On sale",
      cell: (r) => (
        <div className="flex items-center gap-2">
          <Switch
            label={`Sell ${r.name}${r.country_name ? ` in ${r.country_name}` : ""}`}
            checked={!r.hidden}
            onCheckedChange={(on) => toggle(r, !on)}
          />
          {!r.is_active && <Badge tone="warning">Supplier stopped</Badge>}
          {!r.provider.is_enabled && <Badge tone="neutral">Server off</Badge>}
        </div>
      ),
    },
  ]

  const filtering =
    provider !== "all" ||
    type !== "all" ||
    country !== "all" ||
    state !== "all" ||
    q !== ""

  return (
    <div className="space-y-6">
      <PageHeader
        title="Numbers catalogue"
        description="Every number service on every server, per country. Switch one off to stop selling it; it stays off through catalogue syncs."
        actions={
          <Button variant="outline" onClick={sync}>
            <RefreshCw /> Sync{" "}
            {provider === "all" ? "all servers" : "this server"}
          </Button>
        }
      />

      {(meta?.hidden_total ?? 0) > 0 && state !== "hidden" && (
        <Notice title={`${num(meta?.hidden_total ?? 0)} hidden by admins`}>
          <button
            type="button"
            className="font-medium text-primary hover:underline"
            onClick={() => setParam("state", "hidden")}
          >
            Show only hidden ones
          </button>
        </Notice>
      )}
      {error && (
        <Notice tone="danger" title="Couldn't load the catalogue">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(r) => r.id}
        minWidth={1100}
        caption="Number services"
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
        }}
        selection={{
          selected,
          onChange: setSelected,
          bar: () => (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => bulk(true, false)}
                disabled={busy}
              >
                <EyeOff /> Hide
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => bulk(false, false)}
                disabled={busy}
              >
                <Eye /> Show
              </Button>
            </>
          ),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Service name or code, e.g. WhatsApp"
            />
            <Select
              aria-label="Server"
              value={provider}
              onChange={(e) => setParam("provider", e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="all">All servers</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.slug})
                </option>
              ))}
            </Select>
            <Select
              aria-label="Country"
              value={country}
              onChange={(e) => setParam("country", e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="all">All countries</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Type"
              value={type}
              onChange={(e) => setParam("type", e.target.value)}
              className="w-full sm:w-36"
            >
              <option value="all">All types</option>
              <option value="verification">Verification</option>
              <option value="rental">Rental</option>
            </Select>
            <Select
              aria-label="Which"
              value={state}
              onChange={(e) => setParam("state", e.target.value)}
              className="w-full sm:w-52"
            >
              {STATES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Sort"
              value={sort}
              onChange={(e) => setParam("sort", e.target.value, "name")}
              className="w-full sm:w-40"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            {filtering && (meta?.total ?? 0) > 0 && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => bulk(true, true)}
                  disabled={busy}
                >
                  {busy ? <Loader2 className="animate-spin" /> : <EyeOff />}{" "}
                  Hide all {num(meta?.total ?? 0)}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => bulk(false, true)}
                  disabled={busy}
                >
                  Show all
                </Button>
              </>
            )}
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
          title: filtering ? "Nothing matches" : "The catalogue is empty",
          description: filtering
            ? "Try other filters."
            : "Switch a number server on with its keys, then sync.",
        }}
        mobileCard={(r) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {r.country_name ?? "Any country"} · {r.provider.label} ·{" "}
                {r.end_user_price ? fmt(r.end_user_price) : "live price"}
              </p>
              {r.synced_at && (
                <p className="text-[11px] text-muted-foreground">
                  Synced {dateTime(r.synced_at)}
                </p>
              )}
            </div>
            <Switch
              label={`Sell ${r.name}`}
              checked={!r.hidden}
              onCheckedChange={(on) => toggle(r, !on)}
            />
          </div>
        )}
      />
    </div>
  )
}
