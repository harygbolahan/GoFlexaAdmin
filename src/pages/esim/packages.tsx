import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import {
  Eye,
  EyeOff,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Percent,
  RefreshCw,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  Select,
  Switch,
} from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { DetailList, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import {
  OverrideDialog,
  tierPrice,
  usePricingRules,
} from "@/components/pricing/override-dialog"
import { OverrideCell, overridesLink } from "@/components/pricing/override-cell"
import { errorMessage, fieldErrors, type PageMeta } from "@/lib/api/client"
import {
  BULK_MAX,
  bulkHidePackages,
  listPackages,
  packageState,
  presetService,
  syncPackages,
  updatePackage,
  type EsimPackage,
  type PackageFilters,
} from "@/lib/api/catalog"
import type { PickerService } from "@/lib/api/pricing"
import { listAdminProviders, type AdminProvider } from "@/lib/api/providers"
import { getSettingsGroup } from "@/lib/api/settings"
import { dataSize, fullDateTime, money, num, timeAgo, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"

const PER_PAGE = 100

const countryNames = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" })
  } catch {
    return null
  }
})()
const countryName = (code: string) => {
  try {
    return countryNames?.of(code) ?? code
  } catch {
    return code
  }
}

/** Common ISO codes for the country filter; any 2-letter code works. */
const COUNTRY_OPTIONS = [
  "NG",
  "GH",
  "KE",
  "ZA",
  "EG",
  "GB",
  "US",
  "CA",
  "AE",
  "SA",
  "QA",
  "FR",
  "DE",
  "ES",
  "IT",
  "NL",
  "PT",
  "TR",
  "IN",
  "CN",
  "JP",
  "SG",
  "TH",
  "MY",
  "ID",
  "AU",
  "BR",
  "MX",
].sort((a, b) => countryName(a).localeCompare(countryName(b)))

type StateFilter = "" | "listed" | "hidden" | "removed"

const STATE_FILTERS: Record<
  Exclude<StateFilter, "">,
  Partial<PackageFilters>
> = {
  listed: { hidden: false, active: true },
  hidden: { hidden: true, active: true },
  removed: { active: false },
}

const packageName = (p: EsimPackage) => p.display_name ?? p.name

function coverage(p: EsimPackage) {
  const names = p.countries.map(countryName)
  return {
    title:
      p.region ?? (names.length === 1 ? names[0] : `${names.length} countries`),
    detail:
      p.region || names.length > 1
        ? `${names.slice(0, 4).join(", ")}${names.length > 4 ? ` +${names.length - 4}` : ""}`
        : null,
  }
}

export function EsimPackagesPage() {
  usePageTitle("eSIM packages")
  const toast = useToast()
  const navigate = useNavigate()
  const rules = usePricingRules()
  const [params, setParams] = useSearchParams()
  const region = params.get("region") ?? ""
  const country = params.get("country") ?? ""
  const supplier = params.get("supplier") ?? ""
  const state = (params.get("state") ?? "") as StateFilter
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const [suppliers, setSuppliers] = React.useState<AdminProvider[]>([])
  const [rows, setRows] = React.useState<EsimPackage[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [regions, setRegions] = React.useState<string[]>([])
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [hiddenNew, setHiddenNew] = React.useState<boolean | null>(null)
  const [syncing, setSyncing] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string | number>>(
    () => new Set()
  )
  const [bulkBusy, setBulkBusy] = React.useState(false)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})
  const [editing, setEditing] = React.useState<EsimPackage | null>(null)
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

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((all) => setSuppliers(all.filter((p) => p.vertical === "esim")))
      .catch(() => {})
    getSettingsGroup("esim", ctrl.signal)
      .then((s) =>
        setHiddenNew(
          s.find((x) => x.key === "esim.new_packages_hidden")?.value === true
        )
      )
      .catch(() => {})
    return () => ctrl.abort()
  }, [version])

  const queryKey = JSON.stringify([
    region,
    country,
    supplier,
    state,
    page,
    q,
    version,
  ])
  const loading = loadedKey !== queryKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([
      region,
      country,
      supplier,
      state,
      page,
      q,
      version,
    ])
    listPackages(
      {
        region: region || undefined,
        country: country || undefined,
        provider_id: supplier ? Number(supplier) : undefined,
        q: q || undefined,
        ...(state ? STATE_FILTERS[state] : {}),
        page,
        per_page: PER_PAGE,
      },
      ctrl.signal
    )
      .then(({ data, meta, regions }) => {
        setRows(data)
        setMeta(meta)
        setRegions(regions)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(key))
    return () => ctrl.abort()
  }, [region, country, supplier, state, page, q, version])

  const supplierOf = (id: number) => suppliers.find((s) => s.id === id)
  const replace = (p: EsimPackage) =>
    setRows((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? l)

  const setListed = async (p: EsimPackage, listed: boolean) => {
    setBusy((b) => ({ ...b, [p.id]: true }))
    replace({ ...p, hidden: !listed })
    try {
      replace(await updatePackage(p.id, { hidden: !listed }))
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

  const bulk = async (hidden: boolean) => {
    const ids = [...selected].map(Number).slice(0, BULK_MAX)
    setBulkBusy(true)
    try {
      const r = await bulkHidePackages(ids, hidden)
      toast.success(
        hidden ? "Packages hidden" : "Packages listed",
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

  const sync = async () => {
    setSyncing(true)
    try {
      const results = await syncPackages()
      const parts = results.map((r) => {
        const label = supplierOf(r.provider_id)?.label ?? r.slug
        if (r.status === "failed") return `${label}: failed (${r.error})`
        if (r.status === "skipped") return `${label}: keys not set`
        return `${label}: ${r.synced} packages, ${r.created} new${r.created && hiddenNew ? " (hidden)" : r.created ? " (on sale)" : ""}, ${r.deactivated} removed`
      })
      const anyFailed = results.some((r) => r.status === "failed")
      ;(anyFailed ? toast.warning : toast.success)(
        "Package sync finished",
        parts.join(". ") || "No eSIM supplier to sync."
      )
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't sync packages", errorMessage(err))
    } finally {
      setSyncing(false)
    }
  }

  const endUserPrice = (p: EsimPackage) => {
    if (!rules || !p.cost_usd) return null
    const own =
      p.overrides.find((o) => o.is_active && o.tier === "end_user") ??
      p.overrides.find((o) => o.is_active && o.tier === null)
    const r = own
      ? {
          ...rules,
          markups: {
            ...rules.markups,
            "pricing.markup_esim_end_user": {
              type: own.markup_type,
              value: own.markup_value,
            },
          },
        }
      : rules
    return tierPrice(r, "esim", "end_user", Number(p.cost_usd.amount))
  }

  const columns: Column<EsimPackage>[] = [
    {
      id: "name",
      header: "Package",
      cell: (p) => (
        <div className="min-w-0">
          <p className="max-w-64 truncate font-medium">{packageName(p)}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {p.package_code}
            {p.display_name ? ` · ${p.name}` : ""}
          </p>
        </div>
      ),
    },
    {
      id: "coverage",
      header: "Coverage",
      cell: (p) => {
        const c = coverage(p)
        return (
          <div title={p.countries.map(countryName).join(", ")}>
            <p>{c.title}</p>
            {c.detail && (
              <p className="max-w-56 truncate text-xs text-muted-foreground">
                {c.detail}
              </p>
            )}
          </div>
        )
      },
    },
    {
      id: "plan",
      header: "Data / validity",
      cell: (p) => (
        <span className="whitespace-nowrap">
          {p.data_mb ? dataSize(p.data_mb) : "Unlimited"}
          <span className="text-muted-foreground"> · {p.validity_days}d</span>
        </span>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      cell: (p) => (
        <div className="tabular-nums">
          <p>{money(Number(p.cost.amount), p.cost.currency)}</p>
          <p
            className="text-xs text-muted-foreground"
            title={p.cost_note ?? undefined}
          >
            {p.cost_usd ? usd(Number(p.cost_usd.amount)) : "no rate"}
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
          vertical="esim"
          serviceKey={p.service_key}
          overrides={p.overrides}
        />
      ),
    },
    {
      id: "listed",
      header: "Listed",
      cell: (p) => {
        const why = packageState(p)
        return (
          <div className="flex items-center gap-2">
            <Switch
              label={`${p.hidden ? "List" : "Hide"} ${packageName(p)}`}
              checked={!p.hidden}
              disabled={!p.is_active || Boolean(busy[p.id])}
              onCheckedChange={(on) => setListed(p, on)}
            />
            {why && why !== "Hidden" && (
              <Badge tone={why === "No FX rate" ? "warning" : "neutral"}>
                {why}
              </Badge>
            )}
          </div>
        )
      },
    },
  ]

  const noRate = rows?.find((p) => p.is_active && !p.cost_usd)
  const lastSync = suppliers
    .map((s) => s.meta?.packages_synced_at)
    .filter((x): x is string => typeof x === "string")
    .sort()
    .pop()

  return (
    <div className="space-y-6">
      <PageHeader
        title="eSIM"
        description={`Packages synced from the supplier.${lastSync ? ` Last synced ${timeAgo(lastSync)}.` : ""}`}
        actions={
          <Button variant="outline" disabled={syncing} onClick={sync}>
            {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Sync packages
          </Button>
        }
      />

      {hiddenNew !== null && (
        <p className="text-sm text-muted-foreground">
          {hiddenNew
            ? "New packages from a sync arrive hidden until you list them."
            : "New packages from a sync go on sale straight away at the tier markup."}{" "}
          <Link
            to="/settings/esim"
            className="font-medium text-primary hover:underline"
          >
            Change in settings
          </Link>
        </p>
      )}
      {noRate && (
        <Notice tone="warning" title={`${noRate.cost.currency} has no FX rate`}>
          Packages priced in {noRate.cost.currency} are not listed or sold at
          all until it has one.{" "}
          <Link
            to="/pricing/fx-rates"
            className="font-medium text-primary hover:underline"
          >
            Add the rate
          </Link>
        </Notice>
      )}
      {error ? (
        <Notice tone="danger" title="Couldn't load packages">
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
        getKey={(p) => p.id}
        minWidth={1100}
        caption="eSIM packages"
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
                <Eye /> List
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
          title: "No packages match",
          description:
            region || country || supplier || state || q
              ? "Try other filters."
              : "Sync the supplier to pull its packages.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, region or code"
            />
            <Select
              aria-label="Filter by region"
              value={region}
              onChange={(e) => setParam("region", e.target.value)}
              className="w-40"
            >
              <option value="">All regions</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by country"
              value={country}
              onChange={(e) => setParam("country", e.target.value)}
              className="w-44"
            >
              <option value="">Any country</option>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {countryName(c)}
                </option>
              ))}
            </Select>
            {suppliers.length > 1 && (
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
            )}
            <Select
              aria-label="Filter by state"
              value={state}
              onChange={(e) => setParam("state", e.target.value)}
              className="w-44"
            >
              <option value="">Every state</option>
              <option value="listed">Listed</option>
              <option value="hidden">Hidden</option>
              <option value="removed">Removed by supplier</option>
            </Select>
          </>
        }
        actions={(p) => (
          <DropdownMenu
            triggerLabel={`Actions for ${packageName(p)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setEditing(p)}>
              Edit
            </MenuItem>
            <MenuItem
              icon={Percent}
              onClick={() =>
                setOverrideFor(
                  presetService({
                    vertical: "esim",
                    service_key: p.service_key,
                    name: packageName(p),
                    detail: coverage(p).title,
                    provider_id: p.provider_id,
                    supplier_label: supplierOf(p.provider_id)?.label ?? "",
                    cost_usd: p.cost_usd?.amount ?? null,
                    is_active: p.listed,
                    overrides: p.overrides,
                    note: p.cost_note,
                  })
                )
              }
            >
              Price override…
            </MenuItem>
            {p.overrides.length > 0 && (
              <MenuItem
                icon={ListOrdered}
                onClick={() => navigate(overridesLink("esim", p.service_key))}
              >
                View its overrides
              </MenuItem>
            )}
          </DropdownMenu>
        )}
      />

      <PackageDialog
        pkg={editing}
        onClose={() => setEditing(null)}
        onSaved={(p) => {
          replace(p)
          toast.success("Package updated", packageName(p))
        }}
      />
      <OverrideDialog
        open={overrideFor !== null}
        onOpenChange={(o) => !o && setOverrideFor(null)}
        override={null}
        preset={overrideFor}
        defaultVertical="esim"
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

function PackageDialog({
  pkg,
  onClose,
  onSaved,
}: {
  pkg: EsimPackage | null
  onClose: () => void
  onSaved: (p: EsimPackage) => void
}) {
  const [name, setName] = React.useState("")
  const [listed, setListed] = React.useState(true)
  const [error, setError] = React.useState<string | undefined>()
  const [saving, setSaving] = React.useState(false)
  const [shown, setShown] = React.useState<EsimPackage | null>(null)
  if (pkg !== shown) {
    setShown(pkg)
    if (pkg) {
      setName(pkg.display_name ?? "")
      setListed(!pkg.hidden)
      setError(undefined)
      setSaving(false)
    }
  }
  if (!pkg) return null

  const save = async () => {
    const change: Parameters<typeof updatePackage>[1] = {}
    const n = name.trim() || null
    if (n !== pkg.display_name) change.display_name = n
    if (!listed !== pkg.hidden) change.hidden = !listed
    if (!Object.keys(change).length) {
      onClose()
      return
    }
    setSaving(true)
    try {
      onSaved(await updatePackage(pkg.id, change))
      onClose()
    } catch (err) {
      setError(
        fieldErrors(err, { display_name: "name" } as const)?.name ??
          errorMessage(err)
      )
    } finally {
      setSaving(false)
    }
  }

  const c = coverage(pkg)
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit package"
      description={`${pkg.name} · ${pkg.package_code}`}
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
        <Field
          label="Display name"
          error={error}
          hint="Empty uses the supplier's name."
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={pkg.name}
            maxLength={255}
          />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Listed</p>
            <p className="text-[13px] text-muted-foreground">
              {pkg.is_active
                ? "Show it in the customer catalogue."
                : "The supplier no longer lists it."}
            </p>
          </div>
          <Switch
            label="List package"
            checked={listed}
            disabled={!pkg.is_active}
            onCheckedChange={setListed}
          />
        </div>
        <DetailList
          items={[
            ["Coverage", `${c.title}${c.detail ? ` (${c.detail})` : ""}`],
            [
              "Data / validity",
              `${pkg.data_mb ? dataSize(pkg.data_mb) : "Unlimited"} · ${num(pkg.validity_days)} days`,
            ],
            [
              "Cost",
              `${money(Number(pkg.cost.amount), pkg.cost.currency)}${pkg.cost_usd ? ` (${usd(Number(pkg.cost_usd.amount))})` : ""}`,
            ],
            ["Code", pkg.package_code],
            ["Synced", pkg.synced_at ? fullDateTime(pkg.synced_at) : "—"],
          ]}
        />
        {pkg.cost_note && (
          <Notice tone="warning" title="Not sold">
            {pkg.cost_note}
          </Notice>
        )}
      </div>
    </Modal>
  )
}
