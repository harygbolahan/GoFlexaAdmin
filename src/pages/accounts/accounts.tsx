import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import {
  ChevronDown,
  Eye,
  EyeOff,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  MenuSeparator,
  Select,
  Switch,
} from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import { DetailList, Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import {
  OverrideDialog,
  servicePrice,
  usePricingRules,
} from "@/components/pricing/override-dialog"
import { OverrideCell, overridesLink } from "@/components/pricing/override-cell"
import { errorMessage, fieldErrors, type PageMeta } from "@/lib/api/client"
import {
  LISTING_SORTS,
  bulkHideListings,
  catalogSyncOf,
  createAccountCategory,
  deleteAccountCategory,
  listAccountCategories,
  listListings,
  listSupplierCategories,
  listingState,
  listingTitle,
  mapSupplierCategory,
  syncIsActive,
  syncListings,
  syncProgressText,
  updateAccountCategory,
  updateListing,
  type AccountCategory,
  type AccountListing,
  type CatalogSyncState,
  type CategoryInput,
  type ListingFilters,
  type ListingInput,
  type ListingSort,
  type SupplierCategory,
} from "@/lib/api/accounts"
import { BULK_MAX, presetService } from "@/lib/api/catalog"
import type { PickerService } from "@/lib/api/pricing"
import {
  listAdminProviders,
  refreshProviderBalance,
  type AdminProvider,
} from "@/lib/api/providers"
import { getSettingsGroup } from "@/lib/api/settings"
import { fullDateTime, money, num, timeAgo, usd, usd4 } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const SUBNAV = [
  { to: "/accounts/listings", label: "Listings" },
  { to: "/accounts/categories", label: "Categories" },
  { to: "/accounts/category-mappings", label: "Supplier categories" },
]

const PER_PAGE = 100

/** Settings the pages read: whether new listings wait, and the default warranty. */
function useAccountSettings(version: number) {
  const [hiddenNew, setHiddenNew] = React.useState<boolean | null>(null)
  const [warranty, setWarranty] = React.useState<number | null>(null)
  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup("accounts", ctrl.signal)
      .then((s) => {
        const get = (key: string) => s.find((x) => x.key === key)?.value
        setHiddenNew(get("accounts.new_listings_hidden") === true)
        const w = Number(get("accounts.default_warranty_hours"))
        setWarranty(Number.isFinite(w) ? w : null)
      })
      .catch(() => {})
    return () => ctrl.abort()
  }, [version])
  return { hiddenNew, defaultWarranty: warranty }
}

/** The account suppliers, in display order. */
function useAccountSuppliers(version: number) {
  const [suppliers, setSuppliers] = React.useState<AdminProvider[] | null>(null)
  const [tick, setTick] = React.useState(0)
  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((all) => setSuppliers(all.filter((p) => p.vertical === "logs")))
      .catch(() => !ctrl.signal.aborted && setSuppliers((cur) => cur ?? []))
    return () => ctrl.abort()
  }, [version, tick])
  // A sync runs in the background for minutes: look again every few seconds.
  const going = (suppliers ?? []).some((s) => syncIsActive(catalogSyncOf(s)))
  React.useEffect(() => {
    if (!going) return
    const id = window.setInterval(() => setTick((t) => t + 1), 3000)
    return () => window.clearInterval(id)
  }, [going])
  return suppliers
}

/** What a finished sync did, in a sentence. */
function syncSummary(st: CatalogSyncState, hiddenNew: boolean | null) {
  const fresh = st.created
    ? ` ${num(st.created)} new${hiddenNew ? " (hidden)" : " (on sale)"},`
    : ""
  const mapped = st.mapped ? `, ${num(st.mapped)} categories mapped` : ""
  return `${num(st.synced ?? 0)} listings,${fresh} ${num(st.deactivated ?? 0)} removed${mapped}`
}

function useAccountCategories(version: number) {
  const [categories, setCategories] = React.useState<AccountCategory[] | null>(
    null
  )
  const [error, setError] = React.useState<unknown>(null)
  React.useEffect(() => {
    const ctrl = new AbortController()
    listAccountCategories(ctrl.signal)
      .then((c) => {
        setCategories(c)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [version])
  return { categories, setCategories, error }
}

function RetryNotice({
  title,
  error,
  onRetry,
}: {
  title: string
  error: unknown
  onRetry: () => void
}) {
  return (
    <Notice tone="danger" title={title}>
      {errorMessage(error)}{" "}
      <button
        type="button"
        onClick={onRetry}
        className="font-medium text-primary hover:underline"
      >
        Try again
      </button>
    </Notice>
  )
}

const supplierName = (s: AdminProvider | undefined, id: number) =>
  s ? `${s.label} (${s.slug})` : `#${id}`

/* -------------------------------- Listings --------------------------------- */

type StateFilter = "" | "listed" | "hidden" | "removed"

const STATE_FILTERS: Record<
  Exclude<StateFilter, "">,
  Partial<ListingFilters>
> = {
  listed: { hidden: false, active: true },
  hidden: { hidden: true, active: true },
  removed: { active: false },
}

const STATE_TONE: Record<string, "neutral" | "warning" | "danger"> = {
  "Removed by supplier": "neutral",
  "Out of stock": "neutral",
  "Below minimum": "neutral",
  "No cost": "warning",
  "No category": "warning",
  "Category off": "warning",
  "Supplier off": "neutral",
  "Keys missing": "warning",
}

export function ListingsPage() {
  usePageTitle("Account listings")
  const toast = useToast()
  const navigate = useNavigate()
  const rules = usePricingRules()
  const [params, setParams] = useSearchParams()
  const supplier = params.get("supplier") ?? ""
  const category = params.get("category") ?? ""
  const state = (params.get("state") ?? "") as StateFilter
  const sort = (params.get("sort") ?? "supplier") as ListingSort
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const suppliers = useAccountSuppliers(version)
  const { categories } = useAccountCategories(version)
  const { hiddenNew, defaultWarranty } = useAccountSettings(version)
  const [rows, setRows] = React.useState<AccountListing[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [unmapped, setUnmapped] = React.useState(0)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  /** Which sync is running: every supplier, or one supplier's id. */
  const [syncing, setSyncing] = React.useState<"all" | number | null>(null)
  const [checking, setChecking] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string | number>>(
    () => new Set()
  )
  const [bulkBusy, setBulkBusy] = React.useState(false)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})
  const [editing, setEditing] = React.useState<AccountListing | null>(null)
  const [overrideFor, setOverrideFor] = React.useState<PickerService | null>(
    null
  )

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

  const queryKey = JSON.stringify([
    supplier,
    category,
    state,
    sort,
    page,
    q,
    version,
  ])
  const loading = loadedKey !== queryKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([
      supplier,
      category,
      state,
      sort,
      page,
      q,
      version,
    ])
    listListings(
      {
        provider_id: supplier ? Number(supplier) : undefined,
        category:
          category === "none"
            ? "none"
            : category
              ? Number(category)
              : undefined,
        q: q || undefined,
        ...(state ? STATE_FILTERS[state] : {}),
        sort,
        page,
        per_page: PER_PAGE,
      },
      ctrl.signal
    )
      .then(({ data, meta, unmapped }) => {
        setRows(data)
        setMeta(meta)
        setUnmapped(unmapped)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(key))
    return () => ctrl.abort()
  }, [supplier, category, state, sort, page, q, version])

  const supplierOf = (id: number) => suppliers?.find((s) => s.id === id)
  const categoryOf = (id: number | null) =>
    id === null ? undefined : categories?.find((c) => c.id === id)
  const replace = (l: AccountListing) =>
    setRows((list) => list?.map((x) => (x.id === l.id ? l : x)) ?? list)

  const setListed = async (l: AccountListing, listed: boolean) => {
    setBusy((b) => ({ ...b, [l.id]: true }))
    replace({ ...l, hidden: !listed })
    try {
      replace(await updateListing(l.id, { hidden: !listed }))
    } catch (err) {
      replace(l)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[l.id]
        return next
      })
    }
  }

  const bulk = async (hidden: boolean) => {
    const ids = [...selected].map(Number).slice(0, BULK_MAX)
    setBulkBusy(true)
    try {
      const r = await bulkHideListings(ids, hidden)
      toast.success(
        hidden ? "Listings hidden" : "Listings shown",
        `${r.changed} of ${ids.length} changed.`
      )
      setSelected(new Set())
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't change them", errorMessage(err))
    } finally {
      setBulkBusy(false)
    }
  }

  /**
   * Starts a sync in the background and returns at once; the page follows it
   * (progress banner, then a toast when it ends). On a server that runs jobs
   * on the spot (local development) the answer already says how it ended.
   */
  const sync = async (providerId?: number) => {
    setSyncing(providerId ?? "all")
    try {
      const rows = await syncListings(providerId)
      const label = (id: number, slug: string) => supplierOf(id)?.label ?? slug
      const failed = rows.filter((r) => r.status === "failed")
      const started = rows.filter(
        (r) => r.status === "queued" || r.status === "ok"
      )
      const running = rows.filter((r) => r.status === "running")
      if (failed.length) {
        toast.warning(
          "Sync failed",
          failed
            .map(
              (r) => `${label(r.provider_id, r.slug)}: ${r.error ?? "failed"}`
            )
            .join(". ")
        )
      } else if (started.length) {
        toast.info(
          started.length === 1
            ? `Syncing ${label(started[0].provider_id, started[0].slug)}`
            : "Syncing the suppliers",
          "It runs in the background, so you can keep working. The listings refresh when it finishes."
        )
      } else if (running.length) {
        toast.info(
          "Already syncing",
          `${running.map((r) => label(r.provider_id, r.slug)).join(", ")} ${running.length > 1 ? "are" : "is"} still being synced.`
        )
      } else {
        toast.info("Nothing to sync", "No supplier has its keys set.")
      }
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't start the sync", errorMessage(err))
    } finally {
      setSyncing(null)
    }
  }

  // Tell the admin how a background sync ended, and show what it brought in.
  const wasSyncing = React.useRef<Record<number, boolean>>({})
  React.useEffect(() => {
    for (const s of suppliers ?? []) {
      const st = catalogSyncOf(s)
      const active = syncIsActive(st)
      if (wasSyncing.current[s.id] && !active && st) {
        if (st.status === "ok") {
          toast.success(`${s.label} synced`, syncSummary(st, hiddenNew))
        } else {
          toast.error(`${s.label} sync failed`, st.error ?? "It stopped early.")
        }
        setVersion((v) => v + 1)
      }
      wasSyncing.current[s.id] = active
    }
  }, [suppliers, hiddenNew, toast])

  const checkBalances = async () => {
    const list = suppliers ?? []
    if (!list.length) {
      toast.info("No account suppliers", "There is nothing to check.")
      return
    }
    setChecking(true)
    try {
      const readings = await Promise.allSettled(
        list.map((s) => refreshProviderBalance(s.id))
      )
      let low = 0
      let failed = 0
      const parts = readings.map((r, i) => {
        const s = list[i]
        if (r.status === "rejected") {
          failed++
          return `${s.slug}: ${errorMessage(r.reason)}`
        }
        const b = r.value
        if (b.status === "unavailable" || !b.balance) {
          failed++
          return `${s.slug}: ${b.error ?? "no answer"}`
        }
        if (b.status === "low") low++
        return `${s.slug}: ${money(Number(b.balance.amount), b.balance.currency)}${b.status === "low" ? " (low)" : ""}`
      })
      ;(low || failed ? toast.warning : toast.success)(
        low
          ? `${low} supplier balance${low > 1 ? "s are" : " is"} low`
          : "Supplier balances",
        parts.join(". ")
      )
    } finally {
      setChecking(false)
    }
  }

  /** The price before any level discount, with this item's override if it has one. */
  const basePrice = (l: AccountListing) => {
    if (!rules) return null
    const own =
      l.overrides.find((o) => o.is_active)
    const r = own
      ? {
          ...rules,
          markups: {
            ...rules.markups,
            "pricing.markup_logs": {
              type: own.markup_type,
              value: own.markup_value,
            },
          },
        }
      : rules
    return servicePrice(r, "logs", Number(l.cost_usd.amount))
  }

  const columns: Column<AccountListing>[] = [
    {
      id: "title",
      header: "Listing",
      cell: (l) => (
        <div className="min-w-0">
          <p className="max-w-80 truncate font-medium" title={l.title}>
            {listingTitle(l)}
          </p>
          <p className="max-w-80 truncate text-xs text-muted-foreground">
            {supplierOf(l.provider_id)?.slug ?? `#${l.provider_id}`} ·{" "}
            <span className="font-mono">{l.supplier_listing_id}</span>
            {!l.is_instant && " · manual delivery"}
            {l.min_qty > 1 && ` · min ${num(l.min_qty)}`}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: (l) => {
        const c = categoryOf(l.category_id)
        if (l.category_id === null)
          return (
            <div>
              <Badge tone="warning">Unmapped</Badge>
              {l.supplier_category && (
                <p className="mt-0.5 max-w-44 truncate text-xs text-muted-foreground">
                  {l.supplier_category}
                </p>
              )}
            </div>
          )
        return (
          <div>
            <p className={cn(c && !c.is_active && "text-muted-foreground")}>
              {c?.name ?? `#${l.category_id}`}
            </p>
            <p className="max-w-44 truncate text-xs text-muted-foreground">
              {l.account_category_id !== null
                ? "Set by hand"
                : (l.supplier_category ?? "Mapped")}
            </p>
          </div>
        )
      },
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      cell: (l) => (
        <span className="tabular-nums">{usd4(Number(l.cost_usd.amount))}</span>
      ),
    },
    {
      id: "price",
      header: "Base price",
      align: "right",
      cell: (l) => {
        const price = basePrice(l)
        return price === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums" title="End-user price, per account">
            {usd(price)}
          </span>
        )
      },
    },
    {
      id: "markup",
      header: "Markup",
      cell: (l) => (
        <OverrideCell
          vertical="logs"
          serviceKey={l.service_key}
          overrides={l.overrides}
        />
      ),
    },
    {
      id: "stock",
      header: "Stock",
      align: "right",
      cell: (l) =>
        l.stock === null ? (
          <span
            className="text-muted-foreground"
            title="The supplier gives no stock figure"
          >
            —
          </span>
        ) : (
          <span
            className={cn(
              "tabular-nums",
              l.stock === 0 || l.stock < l.min_qty
                ? "text-destructive"
                : l.stock < 10 && "text-warning"
            )}
          >
            {num(l.stock)}
          </span>
        ),
    },
    {
      id: "warranty",
      header: "Warranty",
      align: "right",
      cell: (l) => (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
          {l.warranty_hours !== null
            ? `${l.warranty_hours}h`
            : defaultWarranty !== null
              ? `${defaultWarranty}h default`
              : "Default"}
        </span>
      ),
    },
    {
      id: "listed",
      header: "Listed",
      cell: (l) => {
        const why = listingState(
          l,
          categoryOf(l.category_id),
          supplierOf(l.provider_id)
        )
        return (
          <div className="flex items-center gap-2">
            <Switch
              label={`${l.hidden ? "Show" : "Hide"} ${listingTitle(l)}`}
              checked={!l.hidden}
              disabled={!l.is_active || Boolean(busy[l.id])}
              onCheckedChange={(on) => setListed(l, on)}
            />
            {why && why !== "Hidden" && (
              <Badge tone={STATE_TONE[why] ?? "neutral"}>{why}</Badge>
            )}
          </div>
        )
      },
    },
  ]

  const lastSync = (suppliers ?? [])
    .map((s) => s.meta?.listings_synced_at)
    .filter((x): x is string => typeof x === "string")
    .sort()
    .pop()
  const activeSyncs = (suppliers ?? []).filter((s) =>
    syncIsActive(catalogSyncOf(s))
  )
  /** The latest sync of a supplier ended badly, or went quiet without ending. */
  const brokenSyncs = (suppliers ?? []).flatMap((s) => {
    const st = catalogSyncOf(s)
    if (!st || syncIsActive(st) || st.status === "ok") return []
    return [
      {
        supplier: s,
        message:
          st.status === "failed"
            ? (st.error ?? "It failed.")
            : "It stopped reporting before it finished. If this keeps happening, check that the queue worker is running.",
      },
    ]
  })
  const noneConfigured =
    suppliers !== null &&
    suppliers.length > 0 &&
    suppliers.every((s) => !s.is_configured)
  const filtered = Boolean(supplier || category || state || q)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified Social Media Accounts"
        description={`Stock from the account suppliers, resold with your markup.${lastSync ? ` Last synced ${timeAgo(lastSync)}.` : ""}`}
        actions={
          <>
            <Button
              variant="outline"
              disabled={checking}
              onClick={checkBalances}
            >
              {checking ? <Loader2 className="animate-spin" /> : <Wallet />}
              Check balances
            </Button>
            <div className="flex">
              <Button
                disabled={syncing !== null || activeSyncs.length > 0}
                onClick={() => sync()}
                className="rounded-r-none"
              >
                {syncing === "all" || activeSyncs.length > 0 ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RefreshCw />
                )}
                {activeSyncs.length > 0 ? "Syncing…" : "Sync stock"}
              </Button>
              <DropdownMenu
                triggerLabel="Sync one supplier"
                triggerClassName={cn(
                  buttonVariants({ size: "icon" }),
                  "rounded-l-none border-l-primary-foreground/25",
                  syncing !== null && "pointer-events-none opacity-50"
                )}
                trigger={
                  typeof syncing === "number" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ChevronDown />
                  )
                }
              >
                <p className="px-2.5 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">
                  Sync one supplier
                </p>
                {(suppliers ?? []).map((s) => {
                  const at = s.meta?.listings_synced_at
                  const progress = syncProgressText(catalogSyncOf(s))
                  return (
                    <MenuItem
                      key={s.id}
                      icon={RefreshCw}
                      disabled={!s.is_configured || progress !== null}
                      onClick={() => sync(s.id)}
                    >
                      <span className="flex flex-col">
                        <span>{s.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {!s.is_configured
                            ? "Keys not set"
                            : progress !== null
                              ? `Syncing · ${progress}`
                              : typeof at === "string"
                                ? `Synced ${timeAgo(at)}`
                                : "Never synced"}
                        </span>
                      </span>
                    </MenuItem>
                  )
                })}
                {suppliers !== null && suppliers.length === 0 && (
                  <p className="px-2.5 py-2 text-sm text-muted-foreground">
                    No account suppliers.
                  </p>
                )}
              </DropdownMenu>
            </div>
          </>
        }
      />
      <SubNav items={SUBNAV} />

      {hiddenNew !== null && (
        <p className="text-sm text-muted-foreground">
          {hiddenNew
            ? "New listings from a sync arrive hidden until you show them."
            : "New listings from a sync go on sale straight away at the standard markup."}{" "}
          <Link
            to="/settings/accounts"
            className="font-medium text-primary hover:underline"
          >
            Change in settings
          </Link>
        </p>
      )}
      {activeSyncs.map((s) => (
        <Notice key={s.id} tone="info" title={`Syncing ${s.label}`}>
          {syncProgressText(catalogSyncOf(s))}. A big catalogue takes a few
          minutes because the supplier limits how fast it can be read. You can
          leave this page; the listings refresh when it finishes.
        </Notice>
      ))}
      {brokenSyncs.map(({ supplier, message }) => (
        <Notice
          key={supplier.id}
          tone="warning"
          title={`${supplier.label}'s last sync didn't finish`}
        >
          {message}
        </Notice>
      ))}
      {noneConfigured && (
        <Notice tone="warning" title="No account supplier has its keys">
          Syncs skip suppliers without keys and nothing can be bought from them.{" "}
          <Link
            to="/settings/accounts"
            className="font-medium text-primary hover:underline"
          >
            Add the keys
          </Link>
        </Notice>
      )}
      {unmapped > 0 && category !== "none" && (
        <Notice
          tone="warning"
          title={`${num(unmapped)} listing${unmapped === 1 ? " has" : "s have"} no category`}
        >
          They aren't sold until their supplier category is mapped or you set a
          category on the listing.{" "}
          <button
            type="button"
            onClick={() => setParam("category", "none")}
            className="font-medium text-primary hover:underline"
          >
            Show them
          </button>{" "}
          ·{" "}
          <Link
            to="/accounts/category-mappings?unmapped=1"
            className="font-medium text-primary hover:underline"
          >
            Map supplier categories
          </Link>
        </Notice>
      )}
      {error ? (
        <RetryNotice
          title="Couldn't load listings"
          error={error}
          onRetry={() => setVersion((v) => v + 1)}
        />
      ) : null}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(l) => l.id}
        minWidth={1180}
        caption="Account listings"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? PER_PAGE,
          loading,
          onPageChange: (p) => setParam("page", String(p)),
        }}
        selection={{
          selected,
          onChange: setSelected,
          bar: () => (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => bulk(false)}
              >
                <Eye /> Show
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => bulk(true)}
              >
                <EyeOff /> Hide
              </Button>
              {bulkBusy && <Loader2 className="size-4 animate-spin" />}
            </>
          ),
        }}
        empty={{
          title: "No listings match",
          description: filtered
            ? "Try other filters."
            : "Sync stock to pull the suppliers' listings.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search title or supplier id"
            />
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setParam("category", e.target.value)}
              className="w-44"
            >
              <option value="">All categories</option>
              {(categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_active ? "" : " (off)"}
                </option>
              ))}
              <option value="none">No category</option>
            </Select>
            {(suppliers?.length ?? 0) > 1 && (
              <Select
                aria-label="Filter by supplier"
                value={supplier}
                onChange={(e) => setParam("supplier", e.target.value)}
                className="w-44"
              >
                <option value="">All suppliers</option>
                {(suppliers ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {supplierName(s, s.id)}
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="Filter by state"
              value={state}
              onChange={(e) => setParam("state", e.target.value)}
              className="w-44"
            >
              <option value="">Every state</option>
              <option value="listed">Shown</option>
              <option value="hidden">Hidden</option>
              <option value="removed">Removed by supplier</option>
            </Select>
            <Select
              aria-label="Sort"
              value={sort}
              onChange={(e) =>
                setParam(
                  "sort",
                  e.target.value === "supplier" ? "" : e.target.value
                )
              }
              className="w-44"
            >
              {LISTING_SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(l) => (
          <DropdownMenu
            triggerLabel={`Actions for ${listingTitle(l)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setEditing(l)}>
              Edit
            </MenuItem>
            <MenuItem
              icon={Percent}
              onClick={() =>
                setOverrideFor(
                  presetService({
                    vertical: "logs",
                    service_key: l.service_key,
                    name: listingTitle(l),
                    detail:
                      categoryOf(l.category_id)?.name ??
                      l.supplier_category ??
                      null,
                    provider_id: l.provider_id,
                    supplier_label: supplierOf(l.provider_id)?.label ?? "",
                    cost_usd: l.cost_usd.amount,
                    is_active:
                      listingState(
                        l,
                        categoryOf(l.category_id),
                        supplierOf(l.provider_id)
                      ) === null,
                    overrides: l.overrides,
                  })
                )
              }
            >
              Price override…
            </MenuItem>
            {l.overrides.length > 0 && (
              <MenuItem
                icon={ListOrdered}
                onClick={() => navigate(overridesLink("logs", l.service_key))}
              >
                View its overrides
              </MenuItem>
            )}
          </DropdownMenu>
        )}
      />

      <ListingDialog
        listing={editing}
        categories={categories ?? []}
        supplier={editing ? supplierOf(editing.provider_id) : undefined}
        defaultWarranty={defaultWarranty}
        onClose={() => setEditing(null)}
        onSaved={(l) => {
          replace(l)
          toast.success("Listing updated", listingTitle(l))
        }}
      />
      <OverrideDialog
        open={overrideFor !== null}
        onOpenChange={(o) => !o && setOverrideFor(null)}
        override={null}
        preset={overrideFor}
        defaultVertical="logs"
        rules={rules}
        onSaved={(o) => {
          toast.success(
            "Override added",
            `${o.service?.name ?? o.service_key}. New quotes use it right away.`
          )
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

const MAPPED = "mapped"

function ListingDialog({
  listing,
  categories,
  supplier,
  defaultWarranty,
  onClose,
  onSaved,
}: {
  listing: AccountListing | null
  categories: AccountCategory[]
  supplier: AdminProvider | undefined
  defaultWarranty: number | null
  onClose: () => void
  onSaved: (l: AccountListing) => void
}) {
  const [title, setTitle] = React.useState("")
  const [category, setCategory] = React.useState(MAPPED)
  const [warranty, setWarranty] = React.useState("")
  const [listed, setListed] = React.useState(true)
  const [errors, setErrors] = React.useState<
    Partial<Record<"title" | "category" | "warranty" | "form", string>>
  >({})
  const [saving, setSaving] = React.useState(false)
  const [shown, setShown] = React.useState<AccountListing | null>(null)
  if (listing !== shown) {
    setShown(listing)
    if (listing) {
      setTitle(listing.display_title ?? "")
      setCategory(
        listing.account_category_id === null
          ? MAPPED
          : String(listing.account_category_id)
      )
      setWarranty(
        listing.warranty_hours === null ? "" : String(listing.warranty_hours)
      )
      setListed(!listing.hidden)
      setErrors({})
      setSaving(false)
    }
  }
  if (!listing) return null

  // What "follow the mapping" resolves to, when the row tells us.
  const mappedName =
    listing.account_category_id === null && listing.category_id !== null
      ? categories.find((c) => c.id === listing.category_id)?.name
      : undefined

  const save = async () => {
    const change: Partial<ListingInput> = {}
    const t = title.trim() || null
    if (t !== listing.display_title) change.display_title = t
    const cat = category === MAPPED ? null : Number(category)
    if (cat !== listing.account_category_id) change.account_category_id = cat
    const w = warranty.trim() === "" ? null : Number(warranty)
    if (w !== null && (!Number.isInteger(w) || w < 0 || w > 720)) {
      setErrors({ warranty: "Whole hours from 0 to 720." })
      return
    }
    if (w !== listing.warranty_hours) change.warranty_hours = w
    if (!listed !== listing.hidden) change.hidden = !listed
    if (!Object.keys(change).length) {
      onClose()
      return
    }
    setSaving(true)
    try {
      onSaved(await updateListing(listing.id, change))
      onClose()
    } catch (err) {
      const f = fieldErrors(err, {
        display_title: "title",
        account_category_id: "category",
        warranty_hours: "warranty",
      } as const)
      setErrors(f && Object.keys(f).length ? f : { form: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  const why = listingState(
    { ...listing, hidden: !listed },
    categories.find((c) => c.id === listing.category_id),
    supplier
  )

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit listing"
      description={listing.title}
      size="lg"
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        {errors.form && (
          <Notice tone="danger" title="Couldn't save">
            {errors.form}
          </Notice>
        )}
        <Field
          label="Display title"
          error={errors.title}
          hint="Empty uses the supplier's title."
        >
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={listing.title}
            maxLength={255}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Category"
            error={errors.category}
            hint={
              listing.supplier_category
                ? `Supplier category: ${listing.supplier_category}`
                : "The supplier gives no category."
            }
          >
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value={MAPPED}>
                {listing.supplier_category_id === null
                  ? "None"
                  : `Follow the mapping${mappedName ? ` (${mappedName})` : ""}`}
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_active ? "" : " (off)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Warranty (hours)"
            error={errors.warranty}
            hint={`Empty uses the default${defaultWarranty !== null ? ` (${defaultWarranty}h)` : ""}.`}
          >
            <Input
              type="number"
              min={0}
              max={720}
              inputMode="numeric"
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              placeholder={
                defaultWarranty !== null ? String(defaultWarranty) : ""
              }
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Shown to customers</p>
            <p className="text-[13px] text-muted-foreground">
              {listing.is_active
                ? "Off keeps it out of the catalogue."
                : "The supplier no longer lists it."}
            </p>
          </div>
          <Switch
            label="Show listing"
            checked={listed}
            disabled={!listing.is_active}
            onCheckedChange={setListed}
          />
        </div>
        <DetailList
          items={[
            ["Supplier", supplierName(supplier, listing.provider_id)],
            ["Supplier id", listing.supplier_listing_id],
            ["Cost", usd4(Number(listing.cost_usd.amount))],
            [
              "Stock",
              listing.stock === null ? "Not given" : num(listing.stock),
            ],
            ["Minimum order", num(listing.min_qty)],
            [
              "Delivery",
              listing.is_instant ? "Instant" : "By hand, after purchase",
            ],
            [
              "Buyer gives",
              listing.required_fields.length
                ? listing.required_fields
                    .map((f) => `${f.label}${f.required ? "" : " (optional)"}`)
                    .join(", ")
                : "Nothing",
            ],
            [
              "Service key",
              <code key="k" className="font-mono text-[12px]">
                {listing.service_key}
              </code>,
            ],
            [
              "Synced",
              listing.synced_at ? fullDateTime(listing.synced_at) : "—",
            ],
          ]}
        />
        {why && why !== "Hidden" && (
          <Notice tone="warning" title="Not sold">
            {why}.
          </Notice>
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------- Categories -------------------------------- */

export function AccountCategoriesPage() {
  usePageTitle("Account categories")
  const toast = useToast()
  const confirm = useConfirm()
  const [version, setVersion] = React.useState(0)
  const { categories, setCategories, error } = useAccountCategories(version)
  const [dialog, setDialog] = React.useState<{
    category: AccountCategory | null
  } | null>(null)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})

  const toggle = async (c: AccountCategory, on: boolean) => {
    setBusy((b) => ({ ...b, [c.id]: true }))
    setCategories(
      (l) => l?.map((x) => (x.id === c.id ? { ...x, is_active: on } : x)) ?? l
    )
    try {
      const saved = await updateAccountCategory(c.id, { is_active: on })
      setCategories(
        (l) => l?.map((x) => (x.id === c.id ? { ...x, ...saved } : x)) ?? l
      )
    } catch (err) {
      setCategories((l) => l?.map((x) => (x.id === c.id ? c : x)) ?? l)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[c.id]
        return next
      })
    }
  }

  const remove = async (c: AccountCategory) => {
    const listings = c.listings ?? 0
    const mapped = c.supplier_categories ?? 0
    const parts = [
      listings && `${num(listings)} listing${listings === 1 ? "" : "s"}`,
      mapped && `${num(mapped)} supplier categor${mapped === 1 ? "y" : "ies"}`,
    ].filter(Boolean)
    await confirm({
      title: `Delete ${c.name}?`,
      description: parts.length
        ? `${parts.join(" and ")} lose it and aren't sold until they're mapped again.`
        : "Nothing uses it.",
      confirmLabel: "Delete category",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deleteAccountCategory(c.id)
          toast.success("Category deleted", c.name)
          setVersion((v) => v + 1)
        } catch (err) {
          toast.error("Couldn't delete it", errorMessage(err))
        }
      },
    })
  }

  const columns: Column<AccountCategory>[] = [
    {
      id: "name",
      header: "Category",
      sortValue: (c) => c.name.toLowerCase(),
      cell: (c) => (
        <div>
          <p className="font-medium">{c.name}</p>
          {c.icon && (
            <p className="text-xs text-muted-foreground">Icon: {c.icon}</p>
          )}
        </div>
      ),
    },
    {
      id: "slug",
      header: "Slug",
      cell: (c) => <code className="font-mono text-[12px]">{c.slug}</code>,
    },
    {
      id: "listings",
      header: "Listings",
      align: "right",
      sortValue: (c) => c.listings ?? 0,
      cell: (c) =>
        c.listings ? (
          <Link
            to={`/accounts/listings?category=${c.id}`}
            className="text-primary tabular-nums hover:underline"
          >
            {num(c.listings)}
          </Link>
        ) : (
          <span className="text-muted-foreground tabular-nums">0</span>
        ),
    },
    {
      id: "mapped",
      header: "Supplier categories",
      align: "right",
      sortValue: (c) => c.supplier_categories ?? 0,
      cell: (c) => (
        <span className="tabular-nums">{num(c.supplier_categories ?? 0)}</span>
      ),
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (c) => c.display_order,
      cell: (c) => <span className="tabular-nums">{c.display_order}</span>,
    },
    {
      id: "status",
      header: "Shown",
      cell: (c) => (
        <Switch
          label={`${c.is_active ? "Hide" : "Show"} ${c.name}`}
          checked={c.is_active}
          disabled={Boolean(busy[c.id])}
          onCheckedChange={(on) => toggle(c, on)}
        />
      ),
    },
  ]

  const off = (categories ?? []).filter(
    (c) => !c.is_active && (c.listings ?? 0) > 0
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified Social Media Accounts"
        description="The categories customers browse. Supplier listings are mapped into these."
        actions={
          <Button onClick={() => setDialog({ category: null })}>
            <Plus /> Add category
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      {off.length > 0 && (
        <Notice tone="info" title="Some categories are switched off">
          Listings under {off.map((c) => c.name).join(", ")} aren't sold while
          {off.length === 1 ? " it is" : " they are"} off.
        </Notice>
      )}
      {error ? (
        <RetryNotice
          title="Couldn't load categories"
          error={error}
          onRetry={() => setVersion((v) => v + 1)}
        />
      ) : null}
      <DataTable
        rows={categories ?? []}
        columns={columns}
        getKey={(c) => c.id}
        initialSort={{ id: "order", dir: "asc" }}
        minWidth={760}
        caption="Account categories"
        empty={{
          title: categories === null ? "Loading…" : "No categories yet",
          description:
            categories === null
              ? undefined
              : "Add the categories customers browse, then map supplier categories onto them.",
        }}
        actions={(c) => (
          <DropdownMenu
            triggerLabel={`Actions for ${c.name}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ category: c })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(c)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <CategoryDialog
        open={dialog !== null}
        category={dialog?.category ?? null}
        nextOrder={
          Math.max(0, ...(categories ?? []).map((c) => c.display_order)) + 1
        }
        onClose={() => setDialog(null)}
        onSaved={(c, created) => {
          toast.success(created ? "Category added" : "Category updated", c.name)
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

function CategoryDialog({
  open,
  category,
  nextOrder,
  onClose,
  onSaved,
}: {
  open: boolean
  category: AccountCategory | null
  nextOrder: number
  onClose: () => void
  onSaved: (c: AccountCategory, created: boolean) => void
}) {
  type F = "name" | "slug" | "icon" | "order" | "form"
  const [name, setName] = React.useState("")
  const [slug, setSlug] = React.useState("")
  const [icon, setIcon] = React.useState("")
  const [order, setOrder] = React.useState("")
  const [active, setActive] = React.useState(true)
  const [errors, setErrors] = React.useState<Partial<Record<F, string>>>({})
  const [saving, setSaving] = React.useState(false)
  const [session, setSession] = React.useState<string | null>(null)
  const key = open ? `${category?.id ?? "new"}` : null
  if (key !== session) {
    setSession(key)
    if (open) {
      setName(category?.name ?? "")
      setSlug(category?.slug ?? "")
      setIcon(category?.icon ?? "")
      setOrder(String(category?.display_order ?? nextOrder))
      setActive(category?.is_active ?? true)
      setErrors({})
      setSaving(false)
    }
  }
  if (!open) return null

  const save = async () => {
    const n = name.trim()
    const s = slug.trim()
    const o = Number(order)
    const local: Partial<Record<F, string>> = {}
    if (!n) local.name = "Give it a name."
    if (s && !/^[A-Za-z0-9_-]+$/.test(s))
      local.slug = "Letters, numbers, dashes and underscores only."
    if (order.trim() === "" || !Number.isInteger(o) || o < 0 || o > 65535)
      local.order = "A whole number from 0."
    if (Object.keys(local).length) {
      setErrors(local)
      return
    }
    const input: CategoryInput = {
      name: n,
      icon: icon.trim() || null,
      display_order: o,
      is_active: active,
    }
    if (s) input.slug = s
    setSaving(true)
    try {
      const saved = category
        ? await updateAccountCategory(category.id, input)
        : await createAccountCategory(input)
      onSaved(saved, !category)
      onClose()
    } catch (err) {
      const f = fieldErrors(err, {
        name: "name",
        slug: "slug",
        icon: "icon",
        display_order: "order",
      } as const)
      setErrors(f && Object.keys(f).length ? f : { form: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={category ? "Edit category" : "Add category"}
      description={category?.name}
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            {category ? "Save" : "Add category"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        {errors.form && (
          <Notice tone="danger" title="Couldn't save">
            {errors.form}
          </Notice>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="Instagram"
            />
          </Field>
          <Field
            label="Slug"
            error={errors.slug}
            hint={
              category
                ? "Used in links. Changing it breaks old links."
                : "Used in links. Empty makes one from the name."
            }
          >
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              maxLength={120}
              placeholder="instagram"
            />
          </Field>
          <Field
            label="Icon"
            error={errors.icon}
            hint="A platform name, e.g. instagram, facebook, mail."
          >
            <Input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              maxLength={255}
              placeholder="instagram"
            />
          </Field>
          <Field
            label="Display order"
            error={errors.order}
            hint="Lower comes first."
          >
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Shown to customers</p>
            <p className="text-[13px] text-muted-foreground">
              Off hides the category and stops sales of everything in it.
            </p>
          </div>
          <Switch
            label="Show category"
            checked={active}
            onCheckedChange={setActive}
          />
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------- Supplier category mappings ---------------------- */

export function CategoryMappingsPage() {
  usePageTitle("Supplier categories")
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const supplier = params.get("supplier") ?? ""
  const unmappedOnly = params.get("unmapped") === "1"
  const [q, setQ] = React.useState("")
  const [version, setVersion] = React.useState(0)
  const suppliers = useAccountSuppliers(0)
  const { categories } = useAccountCategories(0)
  const [rows, setRows] = React.useState<SupplierCategory[] | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  React.useEffect(() => {
    const ctrl = new AbortController()
    listSupplierCategories(
      { provider_id: supplier ? Number(supplier) : undefined },
      ctrl.signal
    )
      .then((r) => {
        setRows(r)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [supplier, version])

  const supplierOf = (id: number) => suppliers?.find((s) => s.id === id)
  const categoryOf = (id: number | null) =>
    id === null ? undefined : categories?.find((c) => c.id === id)

  const map = async (row: SupplierCategory, id: number | null) => {
    setBusy((b) => ({ ...b, [row.id]: true }))
    setRows(
      (l) =>
        l?.map((x) =>
          x.id === row.id ? { ...x, account_category_id: id } : x
        ) ?? l
    )
    try {
      const saved = await mapSupplierCategory(row.id, id)
      setRows((l) => l?.map((x) => (x.id === row.id ? saved : x)) ?? l)
      toast.success(
        "Mapping saved",
        id
          ? `${row.supplier_name} → ${categoryOf(id)?.name ?? `#${id}`}. Its listings are sold under it unless set by hand.`
          : `${row.supplier_name} is unmapped. Its listings aren't sold unless set by hand.`
      )
    } catch (err) {
      setRows((l) => l?.map((x) => (x.id === row.id ? row : x)) ?? l)
      toast.error("Couldn't save the mapping", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[row.id]
        return next
      })
    }
  }

  const term = q.trim().toLowerCase()
  const visible = (rows ?? []).filter(
    (r) =>
      (!unmappedOnly || r.account_category_id === null) &&
      (!term ||
        `${r.supplier_name} ${r.supplier_category_id}`
          .toLowerCase()
          .includes(term))
  )
  const unmapped = (rows ?? []).filter((r) => r.account_category_id === null)
  const unmappedListings = unmapped.reduce((n, r) => n + r.listings, 0)

  const columns: Column<SupplierCategory>[] = [
    {
      id: "name",
      header: "Supplier category",
      sortValue: (c) => c.supplier_name.toLowerCase(),
      cell: (c) => (
        <div className="min-w-0">
          <p className="max-w-80 truncate font-medium">{c.supplier_name}</p>
          <p className="text-xs text-muted-foreground">
            {supplierOf(c.provider_id)?.slug ?? `#${c.provider_id}`} ·{" "}
            <span className="font-mono">{c.supplier_category_id}</span>
          </p>
        </div>
      ),
    },
    {
      id: "listings",
      header: "Listings",
      align: "right",
      sortValue: (c) => c.listings,
      cell: (c) => <span className="tabular-nums">{num(c.listings)}</span>,
    },
    {
      id: "maps",
      header: "Shown to customers under",
      sortValue: (c) => categoryOf(c.account_category_id)?.name ?? "~",
      cell: (c) => {
        const current = categoryOf(c.account_category_id)
        return (
          <div className="flex items-center gap-2">
            <Select
              aria-label={`Category for ${c.supplier_name}`}
              value={c.account_category_id ?? ""}
              disabled={Boolean(busy[c.id]) || categories === null}
              className="w-52"
              onChange={(e) =>
                map(c, e.target.value ? Number(e.target.value) : null)
              }
            >
              <option value="">Unmapped</option>
              {(categories ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.is_active ? "" : " (off)"}
                </option>
              ))}
            </Select>
            {current && !current.is_active && (
              <Badge tone="warning">Category off</Badge>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verified Social Media Accounts"
        description="Each supplier groups stock its own way. Map those groups into your categories. A listing given a category by hand keeps it."
      />
      <SubNav items={SUBNAV} />
      {categories !== null && categories.length === 0 && (
        <Notice tone="info" title="No categories yet">
          <Link
            to="/accounts/categories"
            className="font-medium text-primary hover:underline"
          >
            Add your categories
          </Link>{" "}
          first, then map these onto them.
        </Notice>
      )}
      {unmapped.length > 0 && !unmappedOnly && (
        <Notice
          tone="warning"
          title={`${num(unmapped.length)} supplier categor${unmapped.length === 1 ? "y is" : "ies are"} unmapped`}
        >
          {num(unmappedListings)} listing{unmappedListings === 1 ? "" : "s"} in
          them aren't sold unless set by hand.{" "}
          <button
            type="button"
            onClick={() => setParam("unmapped", "1")}
            className="font-medium text-primary hover:underline"
          >
            Show only unmapped
          </button>
        </Notice>
      )}
      {error ? (
        <RetryNotice
          title="Couldn't load supplier categories"
          error={error}
          onRetry={() => setVersion((v) => v + 1)}
        />
      ) : null}
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(c) => c.id}
        minWidth={680}
        caption="Supplier category mappings"
        empty={{
          title:
            rows === null
              ? "Loading…"
              : unmappedOnly || term
                ? "Nothing matches"
                : "No supplier categories yet",
          description:
            rows === null
              ? undefined
              : unmappedOnly || term
                ? "Try other filters."
                : "They appear after the first stock sync.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search supplier categories"
            />
            {(suppliers?.length ?? 0) > 1 && (
              <Select
                aria-label="Filter by supplier"
                value={supplier}
                onChange={(e) => setParam("supplier", e.target.value)}
                className="w-44"
              >
                <option value="">All suppliers</option>
                {(suppliers ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {supplierName(s, s.id)}
                  </option>
                ))}
              </Select>
            )}
            <label className="flex items-center gap-2 text-sm">
              <Switch
                label="Unmapped only"
                checked={unmappedOnly}
                onCheckedChange={(on) => setParam("unmapped", on ? "1" : "")}
              />
              Unmapped only
            </label>
          </>
        }
      />
    </div>
  )
}
