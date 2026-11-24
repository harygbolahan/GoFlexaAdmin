import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import {
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Percent,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Trash2,
  Wallet,
  X,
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
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  OverrideDialog,
  tierPrice,
  usePricingRules,
} from "@/components/pricing/override-dialog"
import { OverrideCell, overridesLink } from "@/components/pricing/override-cell"
import {
  ApiError,
  errorMessage,
  fieldErrors,
  type PageMeta,
} from "@/lib/api/client"
import {
  BULK_MAX,
  NETWORK_CODES,
  NOT_SOLD_TEXT,
  SYNCED_FIELDS,
  bulkActivatePlans,
  createMapping,
  createNetwork,
  createPlan,
  deleteMapping,
  deleteNetwork,
  deletePlan,
  listMappings,
  listNetworks,
  listPlans,
  presetService,
  syncPlans,
  updateMapping,
  updateNetwork,
  updatePlan,
  type DataMapping,
  type DataNetwork,
  type DataPlan,
  type NetworkCode,
  type NetworkInput,
  type NotSoldReason,
  type PlanInput,
} from "@/lib/api/catalog"
import { getSupplierBalances, type SupplierBalance } from "@/lib/api/dashboard"
import type { PickerService } from "@/lib/api/pricing"
import {
  listAdminProviders,
  refreshProviderBalance,
  type AdminProvider,
} from "@/lib/api/providers"
import { dataSize, money, num, timeAgo, usd, usd4 } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

export const SUBNAV = [
  { to: "/data/plans", label: "Plans" },
  { to: "/data/airtime", label: "Airtime" },
  { to: "/data/networks", label: "Networks" },
  { to: "/data/mappings", label: "Supplier mappings" },
  { to: "/data/endpoints", label: "VTU endpoints" },
]

const PER_PAGE = 100

/** Data suppliers, in display order. */
function useDataSuppliers(version = 0) {
  const [suppliers, setSuppliers] = React.useState<AdminProvider[]>([])
  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((all) => setSuppliers(all.filter((p) => p.vertical === "data")))
      .catch(() => {})
    return () => ctrl.abort()
  }, [version])
  return suppliers
}

function useNetworks(version = 0) {
  const [networks, setNetworks] = React.useState<DataNetwork[] | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  React.useEffect(() => {
    const ctrl = new AbortController()
    listNetworks(ctrl.signal)
      .then((n) => {
        setNetworks(n)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [version])
  return { networks, error }
}

const REASON_LINK: Partial<Record<NotSoldReason, string>> = {
  network_off: "/data/networks",
  supplier_off: "/providers",
  keys_missing: "/settings/data",
  not_mapped: "/data/mappings",
  no_fx_rate: "/pricing/fx-rates",
}

const planName = (p: DataPlan) => p.display_name ?? p.name

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <Notice tone="danger" title="Couldn't load this page">
      {errorMessage(error)}{" "}
      <button
        type="button"
        onClick={retry}
        className="font-medium text-primary hover:underline"
      >
        Try again
      </button>
    </Notice>
  )
}

/* ---------------------------------- Plans ---------------------------------- */

type StateFilter = "" | "on" | "off" | "new"

export function DataPlansPage() {
  usePageTitle("Data plans")
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const rules = usePricingRules()
  const [params, setParams] = useSearchParams()
  const network = params.get("network") ?? ""
  const supplier = params.get("supplier") ?? ""
  const state = (params.get("state") ?? "") as StateFilter
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const suppliers = useDataSuppliers(version)
  const { networks } = useNetworks()
  const [rows, setRows] = React.useState<DataPlan[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [newCount, setNewCount] = React.useState(0)
  const [balances, setBalances] = React.useState<
    Record<number, SupplierBalance>
  >({})
  const [checking, setChecking] = React.useState<Record<number, boolean>>({})
  const [syncing, setSyncing] = React.useState<number | null>(null)
  const [selected, setSelected] = React.useState<Set<string | number>>(
    () => new Set()
  )
  const [bulkBusy, setBulkBusy] = React.useState(false)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})
  const [dialog, setDialog] = React.useState<{ plan: DataPlan | null } | null>(
    null
  )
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

  const queryKey = JSON.stringify([network, supplier, state, page, q, version])
  const loading = loadedKey !== queryKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([network, supplier, state, page, q, version])
    listPlans(
      {
        network_id: network ? Number(network) : undefined,
        provider_id: supplier ? Number(supplier) : undefined,
        active:
          state === "on"
            ? true
            : state === "off" || state === "new"
              ? false
              : undefined,
        source: state === "new" ? "sync" : undefined,
        q: q || undefined,
        page,
        per_page: PER_PAGE,
      },
      ctrl.signal
    )
      .then(({ data, meta }) => {
        setRows(data)
        setMeta(meta)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(key))
    return () => ctrl.abort()
  }, [network, supplier, state, page, q, version])

  React.useEffect(() => {
    const ctrl = new AbortController()
    listPlans({ active: false, source: "sync", per_page: 1 }, ctrl.signal)
      .then((p) => setNewCount(p.meta.total))
      .catch(() => {})
    getSupplierBalances(ctrl.signal)
      .then((b) =>
        setBalances(
          Object.fromEntries(
            b.suppliers
              .filter((s) => s.vertical === "data")
              .map((s) => [s.provider_id, s])
          )
        )
      )
      .catch(() => {})
    return () => ctrl.abort()
  }, [version])

  const networkName = (id: number) =>
    networks?.find((n) => n.id === id)?.name ?? `#${id}`
  const supplierOf = (id: number) => suppliers.find((s) => s.id === id)
  const replace = (p: DataPlan) =>
    setRows((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? l)

  const toggle = async (p: DataPlan, on: boolean) => {
    setBusy((b) => ({ ...b, [p.id]: true }))
    replace({ ...p, is_active: on })
    try {
      replace(await updatePlan(p.id, { is_active: on }))
    } catch (err) {
      replace(p)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[p.id]
        return next
      })
    }
  }

  const bulk = async (on: boolean) => {
    const ids = [...selected].map(Number).slice(0, BULK_MAX)
    setBulkBusy(true)
    try {
      const r = await bulkActivatePlans(ids, on)
      toast.success(
        on ? "Plans switched on" : "Plans switched off",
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

  const sync = async (s: AdminProvider) => {
    setSyncing(s.id)
    try {
      const r = await syncPlans(s.id)
      toast.success(
        `${s.label} plans synced`,
        `${r.synced} plans, ${r.created} new (switched off), ${r.deactivated} switched off as gone, ${r.skipped} skipped.`
      )
      setVersion((v) => v + 1)
      if (r.created > 0) setParam("state", "new")
    } catch (err) {
      toast.error(`Couldn't sync ${s.label}`, errorMessage(err))
    } finally {
      setSyncing(null)
    }
  }

  const checkBalance = async (s: AdminProvider) => {
    setChecking((c) => ({ ...c, [s.id]: true }))
    try {
      const reading = await refreshProviderBalance(s.id)
      setBalances((b) => ({ ...b, [s.id]: reading }))
    } catch (err) {
      toast.error("Couldn't check the balance", errorMessage(err))
    } finally {
      setChecking((c) => ({ ...c, [s.id]: false }))
    }
  }

  const remove = async (p: DataPlan) => {
    const ok = await confirm({
      title: `Delete ${planName(p)}?`,
      description: "A plan that has never been ordered is removed for good.",
      confirmLabel: "Delete plan",
      tone: "danger",
    })
    if (!ok) return
    try {
      await deletePlan(p.id)
      toast.success("Plan deleted", planName(p))
      setVersion((v) => v + 1)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const off = await confirm({
          title: "This plan has orders",
          description:
            "It can't be deleted, so its orders keep their history. Switch it off instead?",
          confirmLabel: "Switch it off",
          tone: "warning",
        })
        if (off) toggle(p, false)
      } else toast.error("Couldn't delete it", errorMessage(err))
    }
  }

  const endUserPrice = (p: DataPlan) => {
    if (!rules || !p.cost_usd) return null
    const own =
      p.overrides.find((o) => o.is_active && o.tier === "end_user") ??
      p.overrides.find((o) => o.is_active && o.tier === null)
    const r = own
      ? {
          ...rules,
          markups: {
            ...rules.markups,
            "pricing.markup_data_end_user": {
              type: own.markup_type,
              value: own.markup_value,
            },
          },
        }
      : rules
    return tierPrice(r, "data", "end_user", Number(p.cost_usd))
  }

  const columns: Column<DataPlan>[] = [
    {
      id: "name",
      header: "Plan",
      cell: (p) => (
        <div className="min-w-0">
          <p className="max-w-64 truncate font-medium">{planName(p)}</p>
          <p className="text-xs text-muted-foreground">
            {supplierOf(p.provider_id)?.label ?? `#${p.provider_id}`} ·{" "}
            {p.provider_plan_id}
            {p.source === "manual" ? " · added by hand" : ""}
          </p>
        </div>
      ),
    },
    {
      id: "network",
      header: "Network",
      cell: (p) => (
        <div>
          <p>{networkName(p.network_id)}</p>
          {p.plan_type && (
            <p className="text-xs text-muted-foreground">{p.plan_type}</p>
          )}
        </div>
      ),
    },
    {
      id: "size",
      header: "Size / validity",
      cell: (p) => (
        <span className="whitespace-nowrap">
          {p.size_mb ? dataSize(p.size_mb) : "—"}
          <span className="text-muted-foreground">
            {" "}
            · {p.validity_days ? `${p.validity_days}d` : "—"}
          </span>
        </span>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      cell: (p) => (
        <div className="tabular-nums">
          <p>{money(Number(p.cost_ngn.amount), "NGN")}</p>
          <p className="text-xs text-muted-foreground">
            {p.cost_usd ? usd4(Number(p.cost_usd)) : "no rate"}
          </p>
        </div>
      ),
    },
    {
      id: "price",
      header: "Price",
      align: "right",
      cell: (p) => {
        const price = endUserPrice(p)
        return price === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span className="tabular-nums" title="End-user price">
            {usd(price)}
          </span>
        )
      },
    },
    {
      id: "markup",
      header: "Markup",
      cell: (p) => (
        <OverrideCell
          vertical="data"
          serviceKey={p.service_key}
          overrides={p.overrides}
        />
      ),
    },
    {
      id: "sold",
      header: "On sale",
      cell: (p) =>
        p.sellable ? (
          <Badge tone="success" dot>
            Selling
          </Badge>
        ) : p.not_sold_reason ? (
          REASON_LINK[p.not_sold_reason] ? (
            <Link
              to={REASON_LINK[p.not_sold_reason]!}
              title="Fix this"
              className="hover:opacity-80"
            >
              <Badge
                tone={p.not_sold_reason === "plan_off" ? "neutral" : "warning"}
              >
                {NOT_SOLD_TEXT[p.not_sold_reason]}
              </Badge>
            </Link>
          ) : (
            <Badge>{NOT_SOLD_TEXT[p.not_sold_reason]}</Badge>
          )
        ) : null,
    },
    {
      id: "active",
      header: "On",
      cell: (p) => (
        <Switch
          label={`${p.is_active ? "Switch off" : "Switch on"} ${planName(p)}`}
          checked={p.is_active}
          disabled={Boolean(busy[p.id])}
          onCheckedChange={(on) => toggle(p, on)}
        />
      ),
    },
  ]

  const syncable = suppliers.filter((s) => s.supports_plan_sync)
  const notMapped = rows?.filter(
    (p) => p.not_sold_reason === "not_mapped"
  ).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Nigerian data bundles. Costs are in NGN and sold in USD at the NGN rate plus the markup."
        actions={
          <>
            <DropdownMenu
              triggerLabel="Sync plans"
              triggerClassName={buttonVariants({ variant: "outline" })}
              trigger={
                <>
                  {syncing ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <RefreshCw />
                  )}
                  Sync plans
                </>
              }
            >
              {syncable.length === 0 ? (
                <MenuItem disabled>No supplier has a plan list</MenuItem>
              ) : (
                syncable.map((s) => {
                  const at = s.meta?.plans_synced_at
                  return (
                    <MenuItem
                      key={s.id}
                      icon={RefreshCw}
                      disabled={syncing !== null || !s.is_configured}
                      onClick={() => sync(s)}
                    >
                      {s.label} ({s.slug})
                      {!s.is_configured
                        ? " · keys missing"
                        : typeof at === "string"
                          ? ` · ${timeAgo(at)}`
                          : " · never"}
                    </MenuItem>
                  )
                })
              )}
              <MenuSeparator />
              <MenuItem disabled>
                Others have no plan list: add their plans by hand
              </MenuItem>
            </DropdownMenu>
            <Button onClick={() => setDialog({ plan: null })}>
              <Plus /> Add plan
            </Button>
          </>
        }
      />
      <SubNav items={SUBNAV} />

      {suppliers.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {suppliers.map((s) => {
            const b = balances[s.id]
            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {s.label}
                    <span className="text-xs font-normal text-muted-foreground">
                      {s.slug}
                    </span>
                    <EnabledBadge enabled={s.is_enabled} />
                  </p>
                  <p
                    className={cn(
                      "text-xs",
                      b?.status === "low"
                        ? "text-warning"
                        : "text-muted-foreground"
                    )}
                    title={b?.error ?? undefined}
                  >
                    {!s.is_configured
                      ? "Keys not set"
                      : b?.balance
                        ? `${money(Number(b.balance.amount), b.balance.currency)}${b.balance_usd ? ` (${usd(Number(b.balance_usd.amount))})` : ""}${b.status === "low" ? " · low" : ""} · ${timeAgo(b.checked_at)}`
                        : b
                          ? "Unavailable"
                          : "Not checked"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Check ${s.label} balance`}
                  disabled={!s.is_configured || checking[s.id]}
                  onClick={() => checkBalance(s)}
                >
                  {checking[s.id] ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Wallet />
                  )}
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {newCount > 0 && state !== "new" && (
        <Notice
          tone="info"
          title={`${num(newCount)} synced plans are switched off`}
        >
          New plans from a sync arrive off. Review them and switch on the ones
          to sell.{" "}
          <button
            type="button"
            onClick={() => setParam("state", "new")}
            className="font-medium text-primary hover:underline"
          >
            Show them
          </button>
        </Notice>
      )}
      {notMapped ? (
        <Notice
          tone="warning"
          title="Some plans can't sell: network not mapped"
        >
          {notMapped} plan{notMapped > 1 ? "s" : ""} on this page belong to a
          network their supplier has no mapping for.{" "}
          <Link
            to="/data/mappings"
            className="font-medium text-primary hover:underline"
          >
            Open mappings
          </Link>
        </Notice>
      ) : null}
      {error ? (
        <LoadError error={error} retry={() => setVersion((v) => v + 1)} />
      ) : null}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(p) => p.id}
        minWidth={1150}
        caption="Data plans"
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
                onClick={() => bulk(true)}
              >
                <Power /> Switch on
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => bulk(false)}
              >
                <PowerOff /> Switch off
              </Button>
              {bulkBusy && <Loader2 className="size-4 animate-spin" />}
            </>
          ),
        }}
        empty={{
          title: "No plans match",
          description:
            network || supplier || state || q
              ? "Try other filters."
              : "Sync a supplier's plans or add one by hand.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search plans or supplier id"
            />
            <Select
              aria-label="Filter by network"
              value={network}
              onChange={(e) => setParam("network", e.target.value)}
              className="w-36"
            >
              <option value="">All networks</option>
              {(networks ?? []).map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by supplier"
              value={supplier}
              onChange={(e) => setParam("supplier", e.target.value)}
              className="w-40"
            >
              <option value="">All suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.slug})
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by state"
              value={state}
              onChange={(e) => setParam("state", e.target.value)}
              className="w-44"
            >
              <option value="">On and off</option>
              <option value="on">On</option>
              <option value="off">Off</option>
              <option value="new">New from sync (off)</option>
            </Select>
          </>
        }
        actions={(p) => (
          <DropdownMenu
            triggerLabel={`Actions for ${planName(p)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ plan: p })}>
              Edit
            </MenuItem>
            <MenuItem
              icon={Percent}
              disabled={!p.service_key}
              onClick={() =>
                p.service_key &&
                setOverrideFor(
                  presetService({
                    vertical: "data",
                    service_key: p.service_key,
                    name: planName(p),
                    detail: networkName(p.network_id),
                    provider_id: p.provider_id,
                    supplier_label: supplierOf(p.provider_id)?.label ?? "",
                    cost_usd: p.cost_usd,
                    is_active: p.sellable,
                    overrides: p.overrides,
                    note: p.cost_usd ? null : "No NGN rate.",
                  })
                )
              }
            >
              Price override…
            </MenuItem>
            {p.overrides.length > 0 && p.service_key && (
              <MenuItem
                icon={ListOrdered}
                onClick={() => navigate(overridesLink("data", p.service_key!))}
              >
                View its overrides
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(p)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />

      <PlanDialog
        state={dialog}
        networks={networks ?? []}
        suppliers={suppliers}
        onClose={() => setDialog(null)}
        onSaved={(p, created) => {
          toast.success(created ? "Plan added" : "Plan updated", planName(p))
          if (created) setVersion((v) => v + 1)
          else replace(p)
        }}
      />
      <OverrideDialog
        open={overrideFor !== null}
        onOpenChange={(o) => !o && setOverrideFor(null)}
        override={null}
        preset={overrideFor}
        defaultVertical="data"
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

type PlanForm = Record<
  | "network_id"
  | "provider_id"
  | "provider_plan_id"
  | "name"
  | "display_name"
  | "plan_type"
  | "size_mb"
  | "validity_days"
  | "cost_ngn"
  | "display_order",
  string
> & { is_active: boolean }

function PlanDialog({
  state,
  networks,
  suppliers,
  onClose,
  onSaved,
}: {
  state: { plan: DataPlan | null } | null
  networks: DataNetwork[]
  suppliers: AdminProvider[]
  onClose: () => void
  onSaved: (p: DataPlan, created: boolean) => void
}) {
  const open = state !== null
  const plan = state?.plan ?? null
  const synced = plan?.source === "sync"
  const [form, setForm] = React.useState<PlanForm | null>(null)
  const [errors, setErrors] = React.useState<
    Partial<Record<keyof PlanForm, string>>
  >({})
  const [saving, setSaving] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setForm({
        network_id: String(plan?.network_id ?? networks[0]?.id ?? ""),
        provider_id: String(plan?.provider_id ?? suppliers[0]?.id ?? ""),
        provider_plan_id: plan?.provider_plan_id ?? "",
        name: plan?.name ?? "",
        display_name: plan?.display_name ?? "",
        plan_type: plan?.plan_type ?? "",
        size_mb: plan?.size_mb ? String(plan.size_mb) : "",
        validity_days: plan?.validity_days ? String(plan.validity_days) : "",
        cost_ngn: plan ? String(Number(plan.cost_ngn.amount)) : "",
        display_order: String(plan?.display_order ?? 0),
        is_active: plan?.is_active ?? true,
      })
      setErrors({})
      setSaving(false)
    }
  }
  if (!open || !form) return null

  const set = (k: keyof PlanForm, v: string | boolean) => {
    setForm((f) => (f ? { ...f, [k]: v } : f))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }
  const locked = (k: string) =>
    synced && (SYNCED_FIELDS as readonly string[]).includes(k)
  const int = (v: string) => (v.trim() === "" ? null : Number(v))

  const save = async () => {
    const found: Partial<Record<keyof PlanForm, string>> = {}
    if (!form.name.trim()) found.name = "Enter the supplier's plan name."
    if (!form.provider_plan_id.trim())
      found.provider_plan_id = "Enter the supplier's plan id."
    if (
      !/^\d{1,9}(\.\d{1,4})?$/.test(form.cost_ngn.trim()) ||
      Number(form.cost_ngn) <= 0
    )
      found.cost_ngn = "Enter the NGN cost, more than 0."
    for (const k of ["size_mb", "validity_days"] as const)
      if (form[k].trim() && !/^\d+$/.test(form[k].trim()))
        found[k] = "Whole numbers only."
    if (!/^\d+$/.test(form.display_order.trim()))
      found.display_order = "A whole number from 0."
    setErrors(found)
    if (Object.keys(found).length) return

    const input: PlanInput = {
      network_id: Number(form.network_id),
      provider_id: Number(form.provider_id),
      provider_plan_id: form.provider_plan_id.trim(),
      name: form.name.trim(),
      display_name: form.display_name.trim() || null,
      plan_type: form.plan_type.trim() || null,
      size_mb: int(form.size_mb),
      validity_days: int(form.validity_days),
      cost_ngn: form.cost_ngn.trim(),
      is_active: form.is_active,
      display_order: Number(form.display_order),
    }
    setSaving(true)
    try {
      if (plan) {
        const change: Partial<PlanInput> = {}
        const before: PlanInput = {
          network_id: plan.network_id,
          provider_id: plan.provider_id,
          provider_plan_id: plan.provider_plan_id,
          name: plan.name,
          display_name: plan.display_name,
          plan_type: plan.plan_type,
          size_mb: plan.size_mb,
          validity_days: plan.validity_days,
          cost_ngn: String(Number(plan.cost_ngn.amount)),
          is_active: plan.is_active,
          display_order: plan.display_order,
        }
        for (const k of Object.keys(input) as (keyof PlanInput)[]) {
          if (locked(k)) continue
          const a = k === "cost_ngn" ? Number(input[k]) : input[k]
          const b = k === "cost_ngn" ? Number(before[k]) : before[k]
          if (a !== b) (change as Record<string, unknown>)[k] = input[k]
        }
        onSaved(
          Object.keys(change).length ? await updatePlan(plan.id, change) : plan,
          false
        )
      } else {
        onSaved(await createPlan(input), true)
      }
      onClose()
    } catch (err) {
      setErrors(
        fieldErrors(err, {
          network_id: "network_id",
          provider_id: "provider_id",
          provider_plan_id: "provider_plan_id",
          name: "name",
          display_name: "display_name",
          plan_type: "plan_type",
          size_mb: "size_mb",
          validity_days: "validity_days",
          cost_ngn: "cost_ngn",
          display_order: "display_order",
        } as const) ?? { name: errorMessage(err) }
      )
    } finally {
      setSaving(false)
    }
  }

  const text = (
    k: keyof PlanForm,
    label: string,
    hint?: string,
    numeric?: boolean
  ) => (
    <Field label={label} error={errors[k]} hint={hint}>
      <Input
        value={String(form[k])}
        onChange={(e) => set(k, e.target.value)}
        disabled={locked(k)}
        inputMode={numeric ? "decimal" : undefined}
        aria-invalid={Boolean(errors[k])}
      />
    </Field>
  )

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={plan ? "Edit plan" : "Add plan"}
      description={
        plan
          ? `${plan.name} · ${plan.provider_plan_id}`
          : "A plan you sell that a supplier fulfils."
      }
      size="lg"
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            {plan ? "Save" : "Add plan"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        {synced && (
          <Notice tone="info" title="Synced from the supplier">
            Network, name, type, size, validity and cost come from the
            supplier's list and are rewritten at every sync, so they are locked.
            Display name, on/off and order are yours.
          </Notice>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Network" error={errors.network_id}>
            <Select
              value={form.network_id}
              onChange={(e) => set("network_id", e.target.value)}
              disabled={locked("network_id")}
            >
              {networks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Supplier" error={errors.provider_id}>
            <Select
              value={form.provider_id}
              onChange={(e) => set("provider_id", e.target.value)}
              disabled={Boolean(plan)}
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label} ({s.slug})
                </option>
              ))}
            </Select>
          </Field>
          {text("name", "Supplier's name")}
          {text(
            "display_name",
            "Display name",
            "Optional. Customers see this instead."
          )}
          <Field
            label="Supplier plan id"
            error={errors.provider_plan_id}
            hint="The id the supplier uses for this plan."
          >
            <Input
              value={form.provider_plan_id}
              onChange={(e) => set("provider_plan_id", e.target.value)}
              disabled={synced}
              aria-invalid={Boolean(errors.provider_plan_id)}
            />
          </Field>
          {text(
            "plan_type",
            "Plan type",
            "e.g. SME, GIFTING, CORPORATE GIFTING."
          )}
          {text("size_mb", "Size (MB)", undefined, true)}
          {text("validity_days", "Validity (days)", undefined, true)}
          {text(
            "cost_ngn",
            "Cost (NGN)",
            "Sold in USD at the NGN rate plus the markup.",
            true
          )}
          {text(
            "display_order",
            "Display order",
            "Lower first within a network.",
            true
          )}
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">On</p>
            <p className="text-[13px] text-muted-foreground">
              Offer this plan to customers.
            </p>
          </div>
          <Switch
            label="Plan on"
            checked={form.is_active}
            onCheckedChange={(v) => set("is_active", v)}
          />
        </div>
      </div>
    </Modal>
  )
}

/* -------------------------------- Networks --------------------------------- */

export function DataNetworksPage() {
  usePageTitle("Data networks")
  const toast = useToast()
  const confirm = useConfirm()
  const [version, setVersion] = React.useState(0)
  const { networks, error } = useNetworks(version)
  const [dialog, setDialog] = React.useState<{
    network: DataNetwork | null
  } | null>(null)

  const save = async (n: DataNetwork, change: Partial<NetworkInput>) => {
    try {
      await updateNetwork(n.id, change)
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't change it", errorMessage(err))
    }
  }

  const remove = async (n: DataNetwork) => {
    const ok = await confirm({
      title: `Delete ${n.name}?`,
      description: "A network with no plans and no orders is removed for good.",
      confirmLabel: "Delete network",
      tone: "danger",
    })
    if (!ok) return
    try {
      await deleteNetwork(n.id)
      toast.success("Network deleted", n.name)
      setVersion((v) => v + 1)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const off = await confirm({
          title: `${n.name} is in use`,
          description:
            "It has plans or orders, so it can't be deleted. Switch it off instead? Customers stop seeing it and its plans.",
          confirmLabel: "Switch it off",
          tone: "warning",
        })
        if (off) save(n, { is_active: false })
      } else toast.error("Couldn't delete it", errorMessage(err))
    }
  }

  const used = new Set((networks ?? []).map((n) => n.code))
  const columns: Column<DataNetwork>[] = [
    {
      id: "name",
      header: "Network",
      sortValue: (n) => n.name,
      cell: (n) => (
        <div>
          <p className="font-medium">{n.name}</p>
          <code className="font-mono text-[11px] text-muted-foreground">
            {n.code}
          </code>
        </div>
      ),
    },
    {
      id: "prefixes",
      header: "Prefixes",
      cell: (n) => (
        <div className="flex max-w-96 flex-wrap gap-1">
          {n.prefixes.slice(0, 8).map((p) => (
            <Badge key={p}>{p}</Badge>
          ))}
          {n.prefixes.length > 8 && <Badge>+{n.prefixes.length - 8}</Badge>}
          {!n.prefixes.length && (
            <span className="text-xs text-muted-foreground">None</span>
          )}
        </div>
      ),
    },
    {
      id: "plans",
      header: "Plans",
      align: "right",
      sortValue: (n) => n.plans_count,
      cell: (n) => (
        <Link
          to={`/data/plans?network=${n.id}`}
          className="tabular-nums hover:underline"
        >
          {n.active_plans_count}
          <span className="text-muted-foreground"> / {n.plans_count}</span>
        </Link>
      ),
    },
    {
      id: "mappings",
      header: "Suppliers mapped",
      align: "right",
      sortValue: (n) => n.mappings_count,
      cell: (n) => (
        <Link to="/data/mappings" className="tabular-nums hover:underline">
          {n.mappings_count}
        </Link>
      ),
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (n) => n.display_order,
      cell: (n) => n.display_order,
    },
    {
      id: "status",
      header: "On",
      cell: (n) => (
        <Switch
          label={`${n.is_active ? "Switch off" : "Switch on"} ${n.name}`}
          checked={n.is_active}
          onCheckedChange={async (on) => {
            if (!on) {
              const ok = await confirm({
                title: `Switch off ${n.name}?`,
                description: `Customers stop seeing it and its ${n.active_plans_count} plans on sale.`,
                confirmLabel: "Switch off",
                tone: "warning",
              })
              if (!ok) return
            }
            save(n, { is_active: on })
          }}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="The networks customers can buy data for, and the number prefixes that tell them apart."
        actions={
          <Button
            disabled={used.size >= NETWORK_CODES.length}
            onClick={() => setDialog({ network: null })}
          >
            <Plus /> Add network
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      {error ? (
        <LoadError error={error} retry={() => setVersion((v) => v + 1)} />
      ) : !networks ? (
        <div className="flex justify-center py-20">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : (
        <DataTable
          rows={networks}
          columns={columns}
          getKey={(n) => n.id}
          initialSort={{ id: "order", dir: "asc" }}
          minWidth={860}
          caption="Data networks"
          actions={(n) => (
            <DropdownMenu
              triggerLabel={`Actions for ${n.name}`}
              triggerClassName={buttonVariants({
                variant: "ghost",
                size: "icon-sm",
              })}
              trigger={<MoreHorizontal />}
            >
              <MenuItem icon={Pencil} onClick={() => setDialog({ network: n })}>
                Edit
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={Trash2} danger onClick={() => remove(n)}>
                Delete
              </MenuItem>
            </DropdownMenu>
          )}
        />
      )}
      <NetworkDialog
        state={dialog}
        usedCodes={used}
        onClose={() => setDialog(null)}
        onSaved={(n, created) => {
          toast.success(created ? "Network added" : "Network updated", n.name)
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

function NetworkDialog({
  state,
  usedCodes,
  onClose,
  onSaved,
}: {
  state: { network: DataNetwork | null } | null
  usedCodes: Set<string>
  onClose: () => void
  onSaved: (n: DataNetwork, created: boolean) => void
}) {
  const open = state !== null
  const network = state?.network ?? null
  const free = NETWORK_CODES.filter(
    (c) => c === network?.code || !usedCodes.has(c)
  )
  const [name, setName] = React.useState("")
  const [code, setCode] = React.useState<NetworkCode>("mtn")
  const [prefixes, setPrefixes] = React.useState<string[]>([])
  const [draft, setDraft] = React.useState("")
  const [order, setOrder] = React.useState("0")
  const [active, setActive] = React.useState(true)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(network?.name ?? "")
      setCode(network?.code ?? free[0] ?? "mtn")
      setPrefixes(network?.prefixes ?? [])
      setDraft("")
      setOrder(String(network?.display_order ?? 0))
      setActive(network?.is_active ?? true)
      setErrors({})
      setSaving(false)
    }
  }

  const addPrefixes = () => {
    const parts = draft
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const bad = parts.filter((p) => !/^0\d{3,4}$/.test(p))
    if (bad.length) {
      setErrors((e) => ({
        ...e,
        prefixes: `${bad.join(", ")}: use 4 or 5 digits starting with 0, e.g. 0803.`,
      }))
      return
    }
    setPrefixes((list) => [...new Set([...list, ...parts])].sort())
    setDraft("")
    setErrors((e) => ({ ...e, prefixes: "" }))
  }

  const save = async () => {
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = "Enter the network's name."
    if (!/^\d+$/.test(order.trim())) found.order = "A whole number from 0."
    if (draft.trim())
      found.prefixes = "Press Add (or Enter) to add what you typed."
    setErrors(found)
    if (Object.keys(found).length) return
    const input: NetworkInput = {
      name: name.trim(),
      code,
      prefixes,
      is_active: active,
      display_order: Number(order),
    }
    setSaving(true)
    try {
      onSaved(
        network
          ? await updateNetwork(network.id, input)
          : await createNetwork(input),
        !network
      )
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_FAILED") {
        const out: Record<string, string> = {}
        for (const [k, m] of Object.entries(err.errors)) {
          const key = k.startsWith("prefixes")
            ? "prefixes"
            : k === "display_order"
              ? "order"
              : k
          out[key] = out[key] ? `${out[key]} ${m[0]}` : m[0]
        }
        setErrors(out)
      } else setErrors({ name: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={network ? `Edit ${network.name}` : "Add network"}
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field
            label="Code"
            error={errors.code}
            hint="One of the four supported networks."
          >
            <Select
              value={code}
              onChange={(e) => setCode(e.target.value as NetworkCode)}
              disabled={Boolean(network)}
            >
              {free.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Number prefixes"
          error={errors.prefixes}
          hint="Used to check a number is on this network. Each prefix can belong to one network only."
        >
          <div className="flex gap-2">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addPrefixes()
                }
              }}
              placeholder="0803, 0806"
            />
            <Button type="button" variant="outline" onClick={addPrefixes}>
              Add
            </Button>
          </div>
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {prefixes.map((p) => (
            <Badge key={p}>
              {p}
              <button
                type="button"
                aria-label={`Remove ${p}`}
                onClick={() => setPrefixes((l) => l.filter((x) => x !== p))}
                className="ml-1 hover:text-destructive"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          {!prefixes.length && (
            <span className="text-xs text-muted-foreground">
              No prefixes: the number check can't spot a wrong network.
            </span>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display order" error={errors.order}>
            <Input
              inputMode="numeric"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </Field>
          <div className="space-y-1.5">
            <span className="text-[13px] font-medium">On</span>
            <div className="flex h-10 items-center gap-2">
              <Switch
                label="Network on"
                checked={active}
                onCheckedChange={setActive}
              />
              <span className="text-sm text-muted-foreground">
                {active ? "Shown to customers" : "Hidden with its plans"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* -------------------------------- Mappings --------------------------------- */

export function DataMappingsPage() {
  usePageTitle("Data supplier mappings")
  const toast = useToast()
  const confirm = useConfirm()
  const [version, setVersion] = React.useState(0)
  const suppliers = useDataSuppliers()
  const { networks, error: networksError } = useNetworks()
  const [mappings, setMappings] = React.useState<DataMapping[] | null>(null)
  const [plans, setPlans] = React.useState<DataPlan[]>([])
  const [error, setError] = React.useState<unknown>(null)
  const [cell, setCell] = React.useState<{
    network: DataNetwork
    supplier: AdminProvider
    mapping: DataMapping | null
  } | null>(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listMappings(ctrl.signal)
      .then((m) => {
        setMappings(m)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    listPlans({ active: true, per_page: 500 }, ctrl.signal)
      .then((p) => setPlans(p.data))
      .catch(() => {})
    return () => ctrl.abort()
  }, [version])

  const find = (n: number, s: number) =>
    mappings?.find((m) => m.network_id === n && m.provider_id === s) ?? null
  const planCount = (n: number, s: number) =>
    plans.filter((p) => p.network_id === n && p.provider_id === s).length

  const remove = async (m: DataMapping) => {
    const affected = planCount(m.network_id, m.provider_id)
    const ok = await confirm({
      title: `Remove ${m.network} on ${m.provider}?`,
      description: affected
        ? `${affected} plan${affected > 1 ? "s" : ""} switched on for this network on this supplier stop selling until it is mapped again.`
        : "No plans that are switched on use it.",
      confirmLabel: "Remove mapping",
      tone: affected ? "danger" : "warning",
    })
    if (!ok) return
    try {
      await deleteMapping(m.id)
      toast.success("Mapping removed")
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't remove it", errorMessage(err))
    }
  }

  const failed = error ?? networksError
  const gaps =
    networks && mappings
      ? networks.flatMap((n) =>
          suppliers
            .filter((s) => !find(n.id, s.id) && planCount(n.id, s.id) > 0)
            .map((s) => `${n.name} on ${s.label}`)
        )
      : []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="What each supplier calls each network. A plan only sells when its network is mapped for its supplier."
      />
      <SubNav items={SUBNAV} />
      {failed ? (
        <LoadError error={failed} retry={() => setVersion((v) => v + 1)} />
      ) : null}
      {gaps.length > 0 && (
        <Notice tone="warning" title="Plans that can't sell">
          Switched-on plans exist for {gaps.join(", ")}, but those cells have no
          mapping.
        </Notice>
      )}
      {!networks || !mappings ? (
        !failed && (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        )
      ) : (
        <div className="scrollbar-thin overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">
              Networks by supplier, with each supplier's network id
            </caption>
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  Network
                </th>
                {suppliers.map((s) => (
                  <th
                    key={s.id}
                    scope="col"
                    className="px-4 py-2.5 text-left font-medium"
                  >
                    {s.label} <span className="font-normal">({s.slug})</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {networks.map((n) => (
                <tr key={n.id}>
                  <th scope="row" className="px-4 py-3 text-left font-medium">
                    {n.name}
                    {!n.is_active && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        off
                      </span>
                    )}
                  </th>
                  {suppliers.map((s) => {
                    const m = find(n.id, s.id)
                    const count = planCount(n.id, s.id)
                    return (
                      <td key={s.id} className="px-4 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCell({ network: n, supplier: s, mapping: m })
                          }
                          className={cn(
                            "w-full rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted/60",
                            !m && count > 0 && "border-warning bg-warning/5",
                            !m && count === 0 && "border-dashed"
                          )}
                        >
                          {m ? (
                            <code className="font-mono text-[13px]">
                              {m.provider_network_id}
                            </code>
                          ) : (
                            <span
                              className={cn(
                                "text-xs",
                                count > 0
                                  ? "font-medium text-warning"
                                  : "text-muted-foreground"
                              )}
                            >
                              Not mapped
                            </span>
                          )}
                          <span className="block text-[11px] text-muted-foreground">
                            {count} plan{count === 1 ? "" : "s"} on
                          </span>
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <MappingDialog
        cell={cell}
        onClose={() => setCell(null)}
        onRemove={(m) => {
          setCell(null)
          remove(m)
        }}
        onSaved={() => {
          toast.success("Mapping saved")
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

function MappingDialog({
  cell,
  onClose,
  onRemove,
  onSaved,
}: {
  cell: {
    network: DataNetwork
    supplier: AdminProvider
    mapping: DataMapping | null
  } | null
  onClose: () => void
  onRemove: (m: DataMapping) => void
  onSaved: () => void
}) {
  const [value, setValue] = React.useState("")
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [shown, setShown] = React.useState<typeof cell>(null)
  if (cell !== shown) {
    setShown(cell)
    if (cell) {
      setValue(cell.mapping?.provider_network_id ?? "")
      setError("")
      setSaving(false)
    }
  }
  if (!cell) return null

  const save = async () => {
    const v = value.trim()
    if (!v) {
      setError("Enter what this supplier calls the network, e.g. 1 or MTN.")
      return
    }
    setSaving(true)
    try {
      if (cell.mapping) await updateMapping(cell.mapping.id, v)
      else
        await createMapping({
          network_id: cell.network.id,
          provider_id: cell.supplier.id,
          provider_network_id: v,
        })
      onSaved()
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${cell.network.name} on ${cell.supplier.label}`}
      description={`What ${cell.supplier.slug} calls ${cell.network.name} in its API.`}
      size="sm"
      locked={saving}
      footer={
        <>
          {cell.mapping && (
            <Button
              variant="outline"
              className="mr-auto text-destructive"
              disabled={saving}
              onClick={() => onRemove(cell.mapping!)}
            >
              <Trash2 /> Remove
            </Button>
          )}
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
      <div className="pb-2">
        <Field label="Supplier's network id" error={error}>
          <Input
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError("")
            }}
            maxLength={50}
            autoFocus
          />
        </Field>
      </div>
    </Modal>
  )
}
