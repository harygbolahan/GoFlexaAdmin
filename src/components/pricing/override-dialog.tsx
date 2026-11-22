import * as React from "react"
import { Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Field, Input, Select, Switch } from "@/components/ui/kit"
import { Modal } from "@/components/ui/modal"
import { Notice } from "@/components/ui/page"
import { errorMessage, fieldErrors } from "@/lib/api/client"
import type { OrderVertical } from "@/lib/api/orders"
import {
  createPriceOverride,
  markupKey,
  previewPrice,
  searchPricedServices,
  updatePriceOverride,
  type Markup,
  type MarkupType,
  type PickerService,
  type PriceOverride,
  type PricedService,
  type Tier,
} from "@/lib/api/pricing"
import { getSettingsGroup, type Setting } from "@/lib/api/settings"
import { TIERS, VERTICALS, verticalLabel } from "@/data/common"
import { fullDateTime, timeAgo, usd } from "@/lib/format"
import { cn } from "@/lib/utils"
import { costText, isDecimal, markupText } from "@/pages/pricing/shared"

/**
 * The price-override dialog shared by Pricing → Overrides and the catalogue
 * pages (boosting services, data plans, eSIM packages), with the pieces it
 * previews prices with.
 */

/** What the preview needs from the pricing settings. */
export interface PricingRules {
  markups: Record<string, Markup>
  minPct: number
  minFlat: number
}

export function toRules(settings: Setting[]): PricingRules {
  const markups: Record<string, Markup> = {}
  let minPct = 0
  let minFlat = 0
  for (const s of settings) {
    if (s.key.startsWith("pricing.markup_")) {
      const m = (s.value ?? {}) as { type?: string; value?: unknown }
      markups[s.key] = {
        type: m.type === "flat" ? "flat" : "percent",
        value: String(m.value ?? "0"),
      }
    } else if (s.key === "pricing.min_margin_pct") minPct = Number(s.value)
    else if (s.key === "pricing.min_margin_flat") minFlat = Number(s.value)
  }
  return { markups, minPct, minFlat }
}

export const vLabel = (v: OrderVertical) => verticalLabel(v)

/** "$1.25" or "$0.50–$1.25" for numbers, with "/1,000" for boosting. */
export function costRange(s: PricedService): string {
  if (s.cost_usd === null) return s.note ?? "Cost unknown"
  const min = Number(s.cost_usd)
  const max = Number(s.cost_usd_max ?? s.cost_usd)
  const text = max > min ? `${costText(min)}–${costText(max)}` : costText(min)
  return s.unit === "per_1000" ? `${text} per 1,000` : text
}

/** The markups and minimum margin, loaded once, for price previews. Null until loaded (or if it fails). */
export function usePricingRules(): PricingRules | null {
  const [rules, setRules] = React.useState<PricingRules | null>(null)
  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup("pricing", ctrl.signal)
      .then((s) => setRules(toRules(s)))
      .catch(() => {})
    return () => ctrl.abort()
  }, [])
  return rules
}

/** Today's price for one unit at the tier's markup (no override). */
export function tierPrice(
  rules: PricingRules,
  vertical: OrderVertical,
  tier: Tier,
  costUsd: number
): number | null {
  const m = rules.markups[markupKey(vertical, tier)]
  if (!m) return null
  return (
    previewPrice(
      costUsd,
      { type: m.type, value: Number(m.value) },
      rules.minPct,
      rules.minFlat
    )?.price ?? null
  )
}

/* --------------------------------- Dialog ---------------------------------- */

type DialogErrors = Partial<Record<"service" | "tier" | "value", string>>

export function OverrideDialog({
  open,
  onOpenChange,
  override,
  defaultVertical,
  rules,
  onSaved,
  preset = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  override: PriceOverride | null
  defaultVertical: OrderVertical
  rules: PricingRules | null
  onSaved: (o: PriceOverride, created: boolean) => void
  /** Open on this service, picked already (from a catalogue row). */
  preset?: PickerService | null
}) {
  const editing = override !== null
  const [vertical, setVertical] = React.useState<OrderVertical>(defaultVertical)
  const [search, setSearch] = React.useState("")
  const [results, setResults] = React.useState<PickerService[] | null>(null)
  const [searching, setSearching] = React.useState(false)
  const [searchError, setSearchError] = React.useState<string | null>(null)
  const [picked, setPicked] = React.useState<PickerService | null>(null)
  const [tier, setTier] = React.useState<"" | Tier>("")
  const [type, setType] = React.useState<MarkupType>("percent")
  const [value, setValue] = React.useState("")
  const [isActive, setIsActive] = React.useState(true)
  const [errors, setErrors] = React.useState<DialogErrors>({})
  const [saving, setSaving] = React.useState(false)

  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setVertical(override?.vertical ?? preset?.vertical ?? defaultVertical)
      setSearch("")
      setResults(null)
      setSearchError(null)
      setPicked(preset)
      setTier(override?.tier ?? "")
      setType(override?.markup_type ?? "percent")
      setValue(override ? String(Number(override.markup_value)) : "")
      setIsActive(override?.is_active ?? true)
      setErrors({})
      setSaving(false)
    }
  }

  React.useEffect(() => {
    if (!open || editing || preset) return
    const ctrl = new AbortController()
    const id = window.setTimeout(() => {
      setSearching(true)
      searchPricedServices(vertical, search, ctrl.signal)
        .then((list) => {
          setResults(list)
          setSearchError(null)
        })
        .catch(
          (err) => !ctrl.signal.aborted && setSearchError(errorMessage(err))
        )
        .finally(() => !ctrl.signal.aborted && setSearching(false))
    }, 300)
    return () => {
      window.clearTimeout(id)
      ctrl.abort()
    }
  }, [open, editing, preset, vertical, search])

  const service: PricedService | null = editing
    ? (override?.service ?? null)
    : picked
  const taken = new Set((picked?.overrides ?? []).map((o) => o.tier ?? "every"))

  const save = async () => {
    const found: DialogErrors = {}
    if (!editing && !picked) found.service = "Pick the service this is for."
    if (!isDecimal(value)) found.value = "Enter 0 or more, up to 4 decimals."
    else if (Number(value) > 100000) found.value = "Keep it to 100,000 or less."
    if (!editing && taken.has(tier || "every"))
      found.tier = "This service already has an override for that tier."
    setErrors(found)
    if (Object.keys(found).length) return

    setSaving(true)
    try {
      if (editing && override) {
        const change: Parameters<typeof updatePriceOverride>[1] = {}
        if ((tier || null) !== override.tier) change.tier = tier || null
        if (type !== override.markup_type) change.markup_type = type
        if (Number(value) !== Number(override.markup_value))
          change.markup_value = value.trim()
        if (isActive !== override.is_active) change.is_active = isActive
        if (!Object.keys(change).length) {
          onOpenChange(false)
          return
        }
        onSaved(await updatePriceOverride(override.id, change), false)
      } else if (picked) {
        onSaved(
          await createPriceOverride({
            vertical,
            service_key: picked.service_key,
            tier: tier || null,
            markup_type: type,
            markup_value: value.trim(),
            is_active: isActive,
          }),
          true
        )
      }
      onOpenChange(false)
    } catch (err) {
      const fields = fieldErrors(err, {
        service_key: "service",
        vertical: "service",
        tier: "tier",
        markup_value: "value",
        markup_type: "value",
      } as const)
      setErrors(fields ?? { value: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit override" : "Add override"}
      description="Replaces the tier markup for one service."
      size="lg"
      locked={saving}
      footer={
        <>
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            {editing ? "Save" : "Add override"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        {editing ? (
          <ServiceCard
            vertical={override!.vertical}
            service={override!.service}
            serviceKey={override!.service_key}
          />
        ) : picked ? (
          <div className="space-y-1.5">
            <ServiceCard
              vertical={vertical}
              service={picked}
              serviceKey={picked.service_key}
              action={
                preset ? undefined : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setPicked(null)
                      setErrors({})
                    }}
                  >
                    Change
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
              <Field label="Service type">
                <Select
                  value={vertical}
                  onChange={(e) => {
                    setVertical(e.target.value as OrderVertical)
                    setResults(null)
                  }}
                >
                  {VERTICALS.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Find the service" error={errors.service}>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Name, or the supplier's id"
                    className="pl-9"
                    aria-invalid={Boolean(errors.service)}
                    autoFocus
                  />
                </div>
              </Field>
            </div>
            {vertical === "numbers" && (
              <p className="text-xs text-muted-foreground">
                One number override covers that service in every country on that
                supplier. Rentals are a separate service.
              </p>
            )}
            <div className="max-h-72 scrollbar-thin overflow-y-auto rounded-lg border">
              {searchError ? (
                <p className="p-4 text-sm text-destructive">{searchError}</p>
              ) : results === null || (searching && !results.length) ? (
                <div className="flex justify-center p-6">
                  <Loader2 className="size-5 animate-spin text-primary" />
                </div>
              ) : results.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  {search.trim()
                    ? "Nothing matches. Try another word or the supplier's id."
                    : `The ${vLabel(vertical)} catalogue is empty. Sync it first.`}
                </p>
              ) : (
                <ul className={cn("divide-y", searching && "opacity-60")}>
                  {results.map((s) => (
                    <li key={s.service_key}>
                      <button
                        type="button"
                        onClick={() => {
                          setPicked(s)
                          setErrors({})
                        }}
                        className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {s.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[s.supplier_label, s.detail]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            {s.service_key}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm tabular-nums">
                            {costRange(s)}
                          </span>
                          <div className="flex gap-1">
                            {!s.is_active && <Badge>Off</Badge>}
                            {s.overrides.length > 0 && (
                              <Badge tone="info">
                                {s.overrides.length} override
                                {s.overrides.length > 1 ? "s" : ""}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {results && results.length === 25 && (
              <p className="text-xs text-muted-foreground">
                Showing the first 25. Search to narrow it down.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Applies to" error={errors.tier}>
            <Select
              value={tier}
              onChange={(e) => {
                setTier(e.target.value as "" | Tier)
                setErrors((x) => ({ ...x, tier: undefined }))
              }}
              aria-invalid={Boolean(errors.tier)}
            >
              <option value="" disabled={!editing && taken.has("every")}>
                Every tier{!editing && taken.has("every") ? " (has one)" : ""}
              </option>
              {TIERS.map((t) => (
                <option
                  key={t.key}
                  value={t.key}
                  disabled={!editing && taken.has(t.key)}
                >
                  {t.label}
                  {!editing && taken.has(t.key) ? " (has one)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Markup" error={errors.value}>
            <div className="flex gap-1.5">
              <Select
                aria-label="Markup type"
                value={type}
                onChange={(e) => setType(e.target.value as MarkupType)}
                className="w-[4.5rem] pr-7 pl-2"
              >
                <option value="percent">%</option>
                <option value="flat">$</option>
              </Select>
              <Input
                inputMode="decimal"
                aria-label="Markup value"
                value={value}
                onChange={(e) => {
                  setValue(e.target.value)
                  setErrors((x) => ({ ...x, value: undefined }))
                }}
                aria-invalid={Boolean(errors.value)}
                placeholder={type === "percent" ? "e.g. 20" : "e.g. 0.50"}
                className="text-right"
              />
            </div>
          </Field>
          <div className="space-y-1.5">
            <span className="text-[13px] font-medium">Active</span>
            <div className="flex h-10 items-center gap-2">
              <Switch
                checked={isActive}
                onCheckedChange={setIsActive}
                label="Override active"
              />
              <span className="text-sm text-muted-foreground">
                {isActive ? "On" : "Off: the tier markup applies"}
              </span>
            </div>
          </div>
        </div>

        {service && rules && (
          <TierPreview
            vertical={editing ? override!.vertical : vertical}
            service={service}
            rules={rules}
            tier={tier || null}
            markup={{ type, value: value.trim() }}
            others={
              editing
                ? []
                : (picked?.overrides ?? []).map((o) => o.tier ?? "every")
            }
            active={isActive}
          />
        )}
        {editing && override?.updated_at && (
          <p className="text-xs text-muted-foreground">
            Last changed {timeAgo(override.updated_at)} (
            {fullDateTime(override.updated_at)}).
          </p>
        )}
      </div>
    </Modal>
  )
}

export function ServiceCard({
  vertical,
  service,
  serviceKey,
  action,
}: {
  vertical: OrderVertical
  service: PricedService | null
  serviceKey: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{vLabel(vertical)}</p>
        {service ? (
          <>
            <p className="font-medium">{service.name}</p>
            <p className="text-xs text-muted-foreground">
              {[service.supplier_label, service.detail, costRange(service)]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </>
        ) : (
          <Badge tone="warning">Not in catalogue</Badge>
        )}
        <p className="font-mono text-[11px] text-muted-foreground">
          {serviceKey}
        </p>
      </div>
      {action}
    </div>
  )
}

/** Today's price per tier: with the tier markup, and with this override. */
export function TierPreview({
  vertical,
  service,
  rules,
  tier,
  markup,
  others,
  active,
}: {
  vertical: OrderVertical
  service: PricedService
  rules: PricingRules
  tier: Tier | null
  markup: { type: MarkupType; value: string }
  /** Tiers that already have their own override (create only). */
  others: string[]
  active: boolean
}) {
  if (service.cost_usd === null)
    return (
      <Notice tone="info" title="No preview">
        {service.note ?? "This item has no cost yet."}
      </Notice>
    )
  const cost = Number(service.cost_usd)
  const valid = isDecimal(markup.value)
  const per = service.unit === "per_1000" ? " per 1,000" : ""
  return (
    <div className="overflow-hidden rounded-lg border">
      <p className="border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        At today's cost of {costText(cost)}
        {per}
        {vertical === "numbers" && Number(service.cost_usd_max) > cost
          ? " (the cheapest country)"
          : ""}
        . Minimum margin included.
      </p>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Tier</th>
            <th className="px-3 py-2 text-right font-medium">Tier markup</th>
            <th className="px-3 py-2 text-right font-medium">
              With this override
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {TIERS.map((t) => {
            const tierMarkup = rules.markups[markupKey(vertical, t.key as Tier)]
            const now = tierMarkup
              ? previewPrice(
                  cost,
                  { type: tierMarkup.type, value: Number(tierMarkup.value) },
                  rules.minPct,
                  rules.minFlat
                )
              : null
            const applies =
              active &&
              (tier === t.key || (tier === null && !others.includes(t.key)))
            const next =
              applies && valid
                ? previewPrice(
                    cost,
                    { type: markup.type, value: Number(markup.value) },
                    rules.minPct,
                    rules.minFlat
                  )
                : null
            return (
              <tr key={t.key}>
                <td className="px-3 py-2">{t.label}</td>
                <td className="px-3 py-2 text-right text-muted-foreground tabular-nums">
                  {now ? usd(now.price) : "—"}
                  {tierMarkup && (
                    <span className="ml-1 text-xs">
                      ({markupText(tierMarkup.type, tierMarkup.value)})
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">
                  {next ? (
                    <>
                      {usd(next.price)}
                      {next.minApplied && (
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          (minimum)
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs font-normal text-muted-foreground">
                      {!active
                        ? "Off"
                        : tier === null && others.includes(t.key)
                          ? "Has its own override"
                          : applies
                            ? "—"
                            : "Unchanged"}
                    </span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
