import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  DropdownMenu,
  MenuItem,
  MenuSeparator,
  Select,
  Switch,
} from "@/components/ui/kit"
import { DataTable, type Column, usePerPage } from "@/components/ui/data-table"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import type { OrderVertical } from "@/lib/api/orders"
import {
  deletePriceOverride,
  listPriceOverrides,
  previewPrice,
  updatePriceOverride,
  type PriceOverride,
  type Tier,
} from "@/lib/api/pricing"
import { TIERS, VERTICALS, tierLabel } from "@/data/common"
import { fullDateTime, timeAgo, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import {
  OverrideDialog,
  costRange,
  usePricingRules,
  vLabel,
} from "@/components/pricing/override-dialog"
import { PRICING_SUBNAV, markupText } from "./shared"

export function OverridesPage() {
  usePageTitle("Service overrides")
  const [perPage, setPerPage] = usePerPage()
  const toast = useToast()
  const confirm = useConfirm()

  const [params, setParams] = useSearchParams()
  const serviceKey = params.get("service_key") ?? ""
  const [vertical, setVertical] = React.useState<"" | OrderVertical>(
    () => (params.get("vertical") as OrderVertical | null) ?? ""
  )
  const [tier, setTier] = React.useState<"" | Tier | "all">("")
  const [active, setActive] = React.useState<"" | "on" | "off">("")
  const [page, setPage] = React.useState(1)
  const [rows, setRows] = React.useState<PriceOverride[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const rules = usePricingRules()
  const [dialog, setDialog] = React.useState<{
    override: PriceOverride | null
  } | null>(null)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})

  const queryKey = JSON.stringify([
    vertical,
    tier,
    active,
    page,
    version,
    serviceKey,
  ])
  const loading = loadedKey !== queryKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([
      vertical,
      tier,
      active,
      page,
      version,
      serviceKey,
    ])
    listPriceOverrides(
      {
        vertical: vertical || undefined,
        service_key: serviceKey || undefined,
        tier: tier || undefined,
        is_active: active === "" ? undefined : active === "on",
        page,
        per_page: perPage,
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
  }, [vertical, tier, active, page, version, serviceKey, perPage])

  const filter =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setPage(1)
    }

  const replace = (o: PriceOverride) =>
    setRows((list) => list?.map((r) => (r.id === o.id ? o : r)) ?? list)

  const toggle = async (o: PriceOverride, on: boolean) => {
    setBusy((b) => ({ ...b, [o.id]: true }))
    replace({ ...o, is_active: on })
    try {
      replace(await updatePriceOverride(o.id, { is_active: on }))
      toast.success(
        on ? "Override on" : "Override off",
        on
          ? `${nameOf(o)} uses this markup again.`
          : `${nameOf(o)} falls back to the tier markup.`
      )
    } catch (err) {
      replace(o)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[o.id]
        return next
      })
    }
  }

  const remove = async (o: PriceOverride) => {
    const ok = await confirm({
      title: "Delete this override?",
      description: `${nameOf(o)} goes back to the ${o.tier ? tierLabel(o.tier) : "tier"} markup. The change is written to the audit log.`,
      confirmLabel: "Delete override",
      tone: "danger",
    })
    if (!ok) return
    try {
      await deletePriceOverride(o.id)
      toast.success("Override deleted", nameOf(o))
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't delete it", errorMessage(err))
    }
  }

  const priceNow = (o: PriceOverride) => {
    if (!rules || !o.service?.cost_usd) return null
    return previewPrice(
      Number(o.service.cost_usd),
      { type: o.markup_type, value: Number(o.markup_value) },
      rules.minPct,
      rules.minFlat
    )
  }

  const columns: Column<PriceOverride>[] = [
    {
      id: "service",
      header: "Service",
      cell: (o) => (
        <div className="min-w-0">
          {o.service ? (
            <>
              <p className="font-medium">{o.service.name}</p>
              <p className="text-xs text-muted-foreground">
                {[o.service.supplier_label, o.service.detail]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </>
          ) : (
            <Badge tone="warning">Not in catalogue</Badge>
          )}
          <p className="font-mono text-[11px] text-muted-foreground">
            {o.service_key}
          </p>
        </div>
      ),
    },
    {
      id: "vertical",
      header: "Type",
      cell: (o) => vLabel(o.vertical),
    },
    {
      id: "tier",
      header: "Applies to",
      cell: (o) =>
        o.tier ? (
          tierLabel(o.tier)
        ) : (
          <span className="text-muted-foreground">Every tier</span>
        ),
    },
    {
      id: "markup",
      header: "Markup",
      align: "right",
      cell: (o) => (
        <span className="font-medium tabular-nums">
          {markupText(o.markup_type, o.markup_value)}
        </span>
      ),
    },
    {
      id: "price",
      header: "Price now",
      align: "right",
      cell: (o) => {
        const p = priceNow(o)
        if (!o.service) return <span className="text-muted-foreground">—</span>
        if (!p)
          return (
            <span className="text-xs text-muted-foreground">
              {o.service.note ?? "—"}
            </span>
          )
        return (
          <span
            className="tabular-nums"
            title={`Cost ${costRange(o.service)}${p.minApplied ? ". Raised to the minimum margin." : ""}`}
          >
            {usd(p.price)}
            {o.service.unit === "per_1000" && (
              <span className="text-xs text-muted-foreground"> /1k</span>
            )}
            {o.vertical === "numbers" &&
              Number(o.service.cost_usd_max) > Number(o.service.cost_usd) && (
                <span className="text-xs text-muted-foreground"> from</span>
              )}
          </span>
        )
      },
    },
    {
      id: "active",
      header: "Active",
      cell: (o) => (
        <Switch
          checked={o.is_active}
          disabled={Boolean(busy[o.id])}
          onCheckedChange={(on) => toggle(o, on)}
          label={`${o.is_active ? "Turn off" : "Turn on"} override for ${nameOf(o)}`}
        />
      ),
    },
    {
      id: "updated",
      header: "Updated",
      cell: (o) =>
        o.updated_at ? (
          <span
            className="whitespace-nowrap text-muted-foreground"
            title={fullDateTime(o.updated_at)}
          >
            {timeAgo(o.updated_at)}
          </span>
        ) : null,
    },
  ]

  const gone = rows?.filter((o) => o.service === null).length ?? 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="A different markup for one service, for every tier or for one tier only. The tier's own override beats an every-tier one."
        actions={
          <Button onClick={() => setDialog({ override: null })}>
            <Plus /> Add override
          </Button>
        }
      />
      <SubNav items={PRICING_SUBNAV} />

      {error ? (
        <Notice tone="danger" title="Couldn't load overrides">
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

      {serviceKey && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Showing one service:</span>
          <Badge tone="brand">
            <span className="font-mono">{serviceKey}</span>
            <button
              type="button"
              aria-label="Show every service"
              onClick={() => {
                const next = new URLSearchParams(params)
                next.delete("service_key")
                setParams(next, { replace: true })
                setPage(1)
              }}
              className="ml-1 rounded hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </Badge>
        </div>
      )}

      {gone > 0 && (
        <Notice tone="info" title="Some overrides point at items that are gone">
          {gone} override
          {gone > 1 ? "s on this page price" : " on this page prices"} a service
          the supplier no longer lists. It does nothing until the item comes
          back; delete it if it won't.
        </Notice>
      )}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(o) => o.id}
        minWidth={980}
        caption="Price overrides"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: setPage,
          onPerPageChange: (n) => {
            setPerPage(n)
            setPage(1)
          },
        }}
        empty={{
          title:
            vertical || tier || active ? "No overrides match" : "No overrides",
          description:
            vertical || tier || active
              ? "Try other filters."
              : "Every service uses its tier markup.",
        }}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <Select
              aria-label="Filter by service type"
              value={vertical}
              onChange={(e) =>
                filter(setVertical)(e.target.value as "" | OrderVertical)
              }
              className="w-48"
            >
              <option value="">All service types</option>
              {VERTICALS.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by tier"
              value={tier}
              onChange={(e) =>
                filter(setTier)(e.target.value as "" | Tier | "all")
              }
              className="w-44"
            >
              <option value="">Any tier</option>
              <option value="all">Every tier only</option>
              {TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label} only
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={active}
              onChange={(e) =>
                filter(setActive)(e.target.value as "" | "on" | "off")
              }
              className="w-36"
            >
              <option value="">On and off</option>
              <option value="on">On</option>
              <option value="off">Off</option>
            </Select>
          </div>
        }
        actions={(o) => (
          <DropdownMenu
            triggerLabel={`Actions for ${nameOf(o)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ override: o })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(o)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />

      <OverrideDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        override={dialog?.override ?? null}
        defaultVertical={vertical || "boosting"}
        rules={rules}
        onSaved={(o, created) => {
          toast.success(
            created ? "Override added" : "Override updated",
            `${nameOf(o)}: ${markupText(o.markup_type, o.markup_value)} for ${o.tier ? tierLabel(o.tier) : "every tier"}. New quotes use it right away.`
          )
          if (created) setVersion((v) => v + 1)
          else replace(o)
        }}
      />
    </div>
  )
}

const nameOf = (o: PriceOverride) => o.service?.name ?? o.service_key
