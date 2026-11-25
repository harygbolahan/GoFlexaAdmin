import { api, apiPage, apiWithMeta } from "./client"
import type { OrderVertical } from "./orders"

/**
 * Pricing (admin-only): tier markups and margins live in the `pricing`
 * settings group (lib/api/settings.ts), per-service overrides in
 * /admin/price-overrides, exchange rates in /admin/fx-rates.
 */

export type Tier = "end_user" | "reseller" | "api_user"
export type MarkupType = "percent" | "flat"

/** pricing.markup_{vertical}_{tier}. Value is a decimal string; flat is USD. */
export interface Markup {
  type: MarkupType
  value: string
}

export const markupKey = (vertical: OrderVertical, tier: Tier) =>
  `pricing.markup_${vertical}_${tier}`

/* ------------------------------ Price preview ------------------------------ */

/**
 * The same rule as the backend's PriceCalculator, for previews only (the
 * server always prices for real):
 *   marked  = cost × (1 + v/100)  or  cost + v
 *   minimum = cost + max(cost × pct/100, flat)
 *   price   = max(marked, minimum) rounded half-up to cents; if rounding
 *             drops it under the minimum, the minimum rounded up instead.
 * Works in integer ten-thousandths of a dollar so cents round like the
 * backend's decimals do.
 */
export function previewPrice(
  costUsd: number,
  markup: { type: MarkupType; value: number },
  minPct: number,
  minFlat: number
): { price: number; minApplied: boolean } | null {
  if (
    ![costUsd, markup.value, minPct, minFlat].every(Number.isFinite) ||
    costUsd <= 0
  )
    return null
  const marked =
    markup.type === "percent"
      ? costUsd * (1 + markup.value / 100)
      : costUsd + markup.value
  const minimum = costUsd + Math.max((costUsd * minPct) / 100, minFlat)
  const minApplied = minimum > marked + 1e-12
  const raw = Math.max(marked, minimum)
  // Nudge by a tiny epsilon so 2.675 (stored as 2.67499…) rounds up like a decimal would.
  let price = Math.round((raw + 1e-9) * 100) / 100
  if (price + 1e-9 < minimum) price = Math.ceil((minimum - 1e-9) * 100) / 100
  return { price, minApplied }
}

/* ----------------------------- Price overrides ----------------------------- */

/** A catalogue item an override can price (PricedService). Costs are USD decimal strings. */
export interface PricedService {
  vertical: OrderVertical
  service_key: string
  name: string
  detail: string | null
  provider_id: number
  supplier_label: string
  /** Cost of one unit; for numbers, the cheapest country. Null when it can't be worked out (see note). */
  cost_usd: string | null
  /** For numbers, the dearest country; otherwise the same as cost_usd. */
  cost_usd_max: string | null
  /** Boosting costs are per 1,000. */
  unit: "item" | "per_1000"
  cost: string | null
  cost_currency: string | null
  /** Currently offered to customers. */
  is_active: boolean
  note: string | null
}

export interface PickerService extends PricedService {
  overrides: { id: number; tier: Tier | null; is_active: boolean }[]
}

export interface PriceOverride {
  id: number
  vertical: OrderVertical
  service_key: string
  /** null = every tier. */
  tier: Tier | null
  markup_type: MarkupType
  markup_value: string
  is_active: boolean
  /** The catalogue item, or null when it has left the catalogue. */
  service: PricedService | null
  created_at: string | null
  updated_at: string | null
}

export interface OverrideFilters {
  vertical?: OrderVertical
  /** Exact service key: the overrides of one catalogue item. */
  service_key?: string
  /** "all" = only the every-tier overrides. */
  tier?: Tier | "all"
  is_active?: boolean
  page?: number
  per_page?: number
}

export const listPriceOverrides = (
  filters: OverrideFilters,
  signal?: AbortSignal
) =>
  apiPage<PriceOverride>("/admin/price-overrides", {
    query: {
      vertical: filters.vertical,
      service_key: filters.service_key,
      tier: filters.tier,
      is_active:
        filters.is_active === undefined ? undefined : filters.is_active ? 1 : 0,
      page: filters.page,
      per_page: filters.per_page,
    },
    signal,
  })

export interface OverrideInput {
  vertical: OrderVertical
  service_key: string
  tier: Tier | null
  markup_type: MarkupType
  markup_value: string
  is_active: boolean
}

export const createPriceOverride = (input: OverrideInput) =>
  api<PriceOverride>("/admin/price-overrides", { method: "POST", body: input })

export const updatePriceOverride = (
  id: number,
  change: Partial<Omit<OverrideInput, "vertical" | "service_key">>
) =>
  api<PriceOverride>(`/admin/price-overrides/${id}`, {
    method: "PATCH",
    body: change,
  })

export const deletePriceOverride = (id: number) =>
  api<null>(`/admin/price-overrides/${id}`, { method: "DELETE" })

export const searchPricedServices = (
  vertical: OrderVertical,
  q: string,
  signal?: AbortSignal
) =>
  api<PickerService[]>("/admin/pricing/services", {
    query: { vertical, q: q.trim() || undefined, limit: 25 },
    signal,
  })

/* --------------------------------- FX rates -------------------------------- */

/** One thing that converts through a currency (CurrencyUsage). */
export interface CurrencyUse {
  kind: "data" | "deposits" | "boosting" | "numbers" | "esim"
  label: string
  /** "live": the next quote or deposit uses a new rate. "at_sync": only after the supplier's next catalogue sync. */
  applies: "live" | "at_sync"
  /** The service (and supplier) is switched on. */
  enabled: boolean
  provider_id: number | null
  panel_id: number | null
}

/** "manual" = set by hand; "bachs" = Bachs USD/NGN quotes; "market" = public mid-market feed. */
export type FxSource = "manual" | "bachs" | "market"

/** Currencies Bachs can quote against USD (mirrors App\Domain\Fx\BachsRates). */
export const BACHS_FX_CURRENCIES = ["NGN"]

export interface FxRate {
  currency: string
  /** 8 dp. What is stored. */
  usd_per_unit: string
  /** 4 dp, worked out from usd_per_unit. */
  units_per_usd: string
  spread_pct: string
  /** Automatic sources are re-read every hour. */
  source: FxSource
  /** Automatic sources this currency can follow. */
  auto_sources: FxSource[]
  synced_at: string | null
  /** Why the last automatic sync failed or was not applied. */
  sync_error: string | null
  updated_by: number | null
  updated_by_name: string | null
  updated_at: string | null
  used_by: CurrencyUse[]
}

export interface MissingRate {
  currency: string
  used_by: CurrencyUse[]
}

export async function listFxRates(
  signal?: AbortSignal
): Promise<{ rates: FxRate[]; missing: MissingRate[] }> {
  const { data, meta } = await apiWithMeta<
    FxRate[],
    { missing: MissingRate[] }
  >("/admin/fx-rates", { signal })
  return { rates: data, missing: meta.missing ?? [] }
}

/** With an automatic source the server reads the rate itself; usd_per_unit is not needed. */
export const saveFxRate = (input: {
  currency: string
  usd_per_unit?: string
  spread_pct: string
  source: FxSource
}) => api<FxRate>("/admin/fx-rates", { method: "PUT", body: input })

/** Re-reads every automatic rate now (the server also does it hourly). */
export async function syncFxRates(): Promise<{
  rates: FxRate[]
  missing: MissingRate[]
}> {
  const { data, meta } = await apiWithMeta<
    FxRate[],
    { missing: MissingRate[] }
  >("/admin/fx-rates/sync", { method: "POST" })
  return { rates: data, missing: meta.missing ?? [] }
}

/**
 * "Units per 1 USD" as typed → usd_per_unit as stored (8 dp, half-up), or
 * null if it isn't a positive number or rounds to zero.
 */
export function toUsdPerUnit(unitsPerUsd: string): string | null {
  const n = Number(unitsPerUsd.replace(/,/g, "").trim())
  if (!Number.isFinite(n) || n <= 0) return null
  const scaled = Math.round((1 / n) * 1e8)
  if (scaled < 1) return null
  return (scaled / 1e8).toFixed(8)
}

/** Queues a boosting panel's catalogue sync. */
export const syncSmmPanel = (panelId: number) =>
  api<{ queued: boolean }>(`/admin/boosting/panels/${panelId}/sync`, {
    method: "POST",
  })

/** The only number supplier priced in another currency (numbers.fivesim_currency). */
export const FIVESIM_SLUG = "fivesim"
