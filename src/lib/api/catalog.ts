import { api, apiPage } from "./client"
import type { ApiMoney } from "./dashboard"
import type { MarkupType, PickerService, Tier } from "./pricing"

/**
 * Catalogue admin (admin-only): boosting panels and services, data networks,
 * mappings and plans, and eSIM packages. Costs are the supplier's; selling
 * prices come from Pricing (tier markups and overrides).
 */

/** The brief override list every catalogue row carries. */
export interface RowOverride {
  id: number
  tier: Tier | null
  markup_type: MarkupType
  markup_value: string
  is_active: boolean
}

export interface BulkResult {
  changed: number
  ids: number[]
}

/** The most ids one bulk call takes (BulkCatalogRequest::MAX_IDS). */
export const BULK_MAX = 500

/* --------------------------------- Boosting -------------------------------- */

export interface CatalogSync {
  status: "queued" | "ok" | "failed" | "skipped"
  at: string
  error?: string
  synced?: number
  created?: number
  unsupported?: number
  deactivated?: number
  /** New services arrived hidden (boosting.new_services_hidden). */
  hidden_new?: boolean
  /** A forced resync set this many existing services to the new-services-hidden setting. */
  visibility_applied?: number
}

export interface SmmPanel {
  id: number
  provider_id: number
  slug: string
  /** Private: never shown to customers. */
  name: string
  api_url: string
  api_key_set: boolean
  api_key_hint: string | null
  currency: string
  /** What customers see. */
  label: string
  is_enabled: boolean
  display_order: number
  services: { total: number; sellable: number }
  orders_count: number
  open_orders_count: number
  catalog_sync: CatalogSync | null
  catalog_synced_at: string | null
  statuses_synced_at: string | null
  created_at: string | null
}

export interface PanelInput {
  name: string
  api_url: string
  /** Omit to keep, null to clear. */
  api_key?: string | null
  currency: string
  label: string
  is_enabled: boolean
  display_order?: number
}

export const listPanels = (signal?: AbortSignal) =>
  api<SmmPanel[]>("/admin/boosting/panels", { signal })

export const getPanel = (id: number, signal?: AbortSignal) =>
  api<SmmPanel>(`/admin/boosting/panels/${id}`, { signal })

export const createPanel = (input: PanelInput) =>
  api<SmmPanel>("/admin/boosting/panels", { method: "POST", body: input })

export const updatePanel = (id: number, change: Partial<PanelInput>) =>
  api<SmmPanel>(`/admin/boosting/panels/${id}`, {
    method: "PATCH",
    body: change,
  })

export const deletePanel = (id: number) =>
  api<null>(`/admin/boosting/panels/${id}`, { method: "DELETE" })

export interface SmmService {
  id: number
  panel_id: number
  panel_service_id: string
  service_key: string
  name: string
  display_name: string | null
  category: string
  display_category: string | null
  panel_type: string
  order_type: string | null
  supported: boolean
  /** USD (converted at sync), 6 dp. */
  rate_per_1000_usd: string
  min: number
  max: number
  refill: boolean
  cancel: boolean
  hidden: boolean
  /** The panel still lists it (set by sync). */
  is_active: boolean
  sellable: boolean
  overrides: RowOverride[]
  synced_at: string | null
}

export interface ServiceFilters {
  panel?: number
  q?: string
  category?: string
  sellable?: boolean
  hidden?: boolean
  active?: boolean
  supported?: boolean
  page?: number
  per_page?: number
}

const bool = (v: boolean | undefined) =>
  v === undefined ? undefined : v ? 1 : 0

export const listServices = (f: ServiceFilters, signal?: AbortSignal) =>
  apiPage<SmmService>("/admin/boosting/services", {
    query: {
      panel: f.panel,
      q: f.q?.trim() || undefined,
      category: f.category || undefined,
      sellable: bool(f.sellable),
      hidden: bool(f.hidden),
      active: bool(f.active),
      supported: bool(f.supported),
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })

export const updateService = (
  id: number,
  change: Partial<{
    display_name: string | null
    display_category: string | null
    hidden: boolean
  }>
) =>
  api<SmmService>(`/admin/boosting/services/${id}`, {
    method: "PATCH",
    body: change,
  })

export const bulkHideServices = (ids: number[], hidden: boolean) =>
  api<BulkResult>("/admin/boosting/services/bulk", {
    method: "PATCH",
    body: { ids, hidden },
  })

export interface SmmCategory {
  name: string
  services: number
  sellable: number
}

export const listCategories = (panel?: number, signal?: AbortSignal) =>
  api<SmmCategory[]>("/admin/boosting/categories", {
    query: { panel },
    signal,
  })

export const serviceName = (s: SmmService) => s.display_name ?? s.name
export const serviceCategory = (s: SmmService) =>
  s.display_category ?? s.category

/** Why a service isn't on sale, or null when it is. */
export function serviceState(s: SmmService): string | null {
  if (!s.is_active) return "Removed by panel"
  if (!s.supported) return "Unsupported type"
  if (Number(s.rate_per_1000_usd) <= 0) return "No price"
  if (s.hidden) return "Hidden"
  return null
}

/* ----------------------------------- Data ---------------------------------- */

export type NetworkCode = "mtn" | "airtel" | "glo" | "9mobile"
export const NETWORK_CODES: NetworkCode[] = ["mtn", "airtel", "glo", "9mobile"]

export interface DataNetwork {
  id: number
  name: string
  code: NetworkCode
  prefixes: string[]
  is_active: boolean
  display_order: number
  plans_count: number
  active_plans_count: number
  mappings_count: number
}

export const listNetworks = (signal?: AbortSignal) =>
  api<DataNetwork[]>("/admin/data/networks", { signal })

export type NetworkInput = Pick<
  DataNetwork,
  "name" | "code" | "prefixes" | "is_active" | "display_order"
>

export const createNetwork = (input: NetworkInput) =>
  api<DataNetwork>("/admin/data/networks", { method: "POST", body: input })

export const updateNetwork = (id: number, change: Partial<NetworkInput>) =>
  api<DataNetwork>(`/admin/data/networks/${id}`, {
    method: "PATCH",
    body: change,
  })

export const deleteNetwork = (id: number) =>
  api<null>(`/admin/data/networks/${id}`, { method: "DELETE" })

export interface DataMapping {
  id: number
  network_id: number
  network: string
  provider_id: number
  /** Supplier slug. */
  provider: string
  provider_network_id: string
}

export const listMappings = (signal?: AbortSignal) =>
  api<DataMapping[]>("/admin/data/mappings", { signal })

export const createMapping = (input: {
  network_id: number
  provider_id: number
  provider_network_id: string
}) => api<DataMapping>("/admin/data/mappings", { method: "POST", body: input })

export const updateMapping = (id: number, provider_network_id: string) =>
  api<DataMapping>(`/admin/data/mappings/${id}`, {
    method: "PATCH",
    body: { provider_network_id },
  })

export const deleteMapping = (id: number) =>
  api<null>(`/admin/data/mappings/${id}`, { method: "DELETE" })

export type NotSoldReason =
  | "plan_off"
  | "network_off"
  | "supplier_off"
  | "keys_missing"
  | "not_mapped"
  | "no_fx_rate"

export const NOT_SOLD_TEXT: Record<NotSoldReason, string> = {
  plan_off: "Plan off",
  network_off: "Network off",
  supplier_off: "Supplier off",
  keys_missing: "Supplier keys missing",
  not_mapped: "Network not mapped",
  no_fx_rate: "No NGN rate",
}

export interface DataPlan {
  id: number
  network_id: number
  provider_id: number
  provider_plan_id: string
  service_key: string | null
  name: string
  display_name: string | null
  plan_type: string | null
  size_mb: number | null
  validity_days: number | null
  cost_ngn: ApiMoney
  /** NGN cost in USD with the spread, 4 dp; null without an NGN rate. */
  cost_usd: string | null
  is_active: boolean
  sellable: boolean
  not_sold_reason: NotSoldReason | null
  source: "sync" | "manual"
  display_order: number
  overrides: RowOverride[]
  synced_at: string | null
  updated_at: string | null
}

export interface PlanFilters {
  network_id?: number
  provider_id?: number
  active?: boolean
  source?: "sync" | "manual"
  q?: string
  page?: number
  per_page?: number
}

export const listPlans = (f: PlanFilters, signal?: AbortSignal) =>
  apiPage<DataPlan>("/admin/data/plans", {
    query: {
      network_id: f.network_id,
      provider_id: f.provider_id,
      active: bool(f.active),
      source: f.source,
      q: f.q?.trim() || undefined,
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })

export interface PlanInput {
  network_id: number
  provider_id: number
  provider_plan_id: string
  name: string
  display_name: string | null
  plan_type: string | null
  size_mb: number | null
  validity_days: number | null
  cost_ngn: string
  is_active: boolean
  display_order: number
}

export const createPlan = (input: PlanInput) =>
  api<DataPlan>("/admin/data/plans", { method: "POST", body: input })

export const updatePlan = (id: number, change: Partial<PlanInput>) =>
  api<DataPlan>(`/admin/data/plans/${id}`, { method: "PATCH", body: change })

export const deletePlan = (id: number) =>
  api<null>(`/admin/data/plans/${id}`, { method: "DELETE" })

export const bulkActivatePlans = (ids: number[], is_active: boolean) =>
  api<BulkResult>("/admin/data/plans/bulk", {
    method: "PATCH",
    body: { ids, is_active },
  })

export interface PlanSyncResult {
  synced: number
  created: number
  skipped: number
  deactivated: number
}

export const syncPlans = (providerId: number) =>
  api<PlanSyncResult>(`/admin/data/providers/${providerId}/sync-plans`, {
    method: "POST",
  })

/** Fields a plan sync rewrites; locked on synced plans. */
export const SYNCED_FIELDS = [
  "network_id",
  "name",
  "plan_type",
  "size_mb",
  "validity_days",
  "cost_ngn",
] as const

/* ----------------------------------- eSIM ---------------------------------- */

export interface EsimPackage {
  id: number
  provider_id: number
  package_code: string
  service_key: string
  name: string
  display_name: string | null
  region: string | null
  countries: string[]
  data_mb: number | null
  validity_days: number
  cost: ApiMoney
  cost_usd: ApiMoney | null
  cost_note: string | null
  hidden: boolean
  /** The supplier still lists it. */
  is_active: boolean
  listed: boolean
  overrides: RowOverride[]
  synced_at: string | null
}

export interface PackageFilters {
  provider_id?: number
  country?: string
  region?: string
  q?: string
  hidden?: boolean
  active?: boolean
  page?: number
  per_page?: number
}

export async function listPackages(f: PackageFilters, signal?: AbortSignal) {
  const page = await apiPage<EsimPackage>("/admin/esim/packages", {
    query: {
      provider_id: f.provider_id,
      country: f.country || undefined,
      region: f.region || undefined,
      q: f.q?.trim() || undefined,
      hidden: bool(f.hidden),
      active: bool(f.active),
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })
  const regions = (page.meta as unknown as { regions?: string[] }).regions
  return { ...page, regions: regions ?? [] }
}

export const updatePackage = (
  id: number,
  change: Partial<{ display_name: string | null; hidden: boolean }>
) =>
  api<EsimPackage>(`/admin/esim/packages/${id}`, {
    method: "PATCH",
    body: change,
  })

export const bulkHidePackages = (ids: number[], hidden: boolean) =>
  api<BulkResult>("/admin/esim/packages/bulk", {
    method: "PATCH",
    body: { ids, hidden },
  })

export interface EsimSyncRow {
  provider_id: number
  slug: string
  status: "synced" | "skipped" | "failed"
  synced?: number
  created?: number
  deactivated?: number
  error?: string
}

export const syncPackages = (providerId?: number) =>
  api<EsimSyncRow[]>("/admin/esim/sync", {
    method: "POST",
    body: providerId ? { provider_id: providerId } : {},
  })

/** Why a package isn't listed, or null when it is. */
export function packageState(p: EsimPackage): string | null {
  if (!p.is_active) return "Removed by supplier"
  if (Number(p.cost.amount) <= 0) return "No cost"
  if (!p.cost_usd) return "No FX rate"
  if (p.hidden) return "Hidden"
  return null
}

/* ------------------------------ Override preset ----------------------------- */

/** A catalogue row as the shared override dialog's preset service. */
export function presetService(input: {
  vertical: PickerService["vertical"]
  service_key: string
  name: string
  detail: string | null
  provider_id: number
  supplier_label: string
  cost_usd: string | null
  unit?: PickerService["unit"]
  is_active: boolean
  overrides: RowOverride[]
  note?: string | null
}): PickerService {
  return {
    vertical: input.vertical,
    service_key: input.service_key,
    name: input.name,
    detail: input.detail,
    provider_id: input.provider_id,
    supplier_label: input.supplier_label,
    cost_usd: input.cost_usd,
    cost_usd_max: input.cost_usd,
    unit: input.unit ?? "item",
    cost: input.cost_usd,
    cost_currency: "USD",
    is_active: input.is_active,
    note: input.note ?? null,
    overrides: input.overrides.map((o) => ({
      id: o.id,
      tier: o.tier,
      is_active: o.is_active,
    })),
  }
}

/* --------------------------------- Airtime --------------------------------- */

/** GET /admin/data/airtime: the airtime overview. */
export interface AirtimeOverview {
  available: boolean
  /** Why it can't sell: disabled, no_fx_rate, no_provider, provider_off, keys_missing, no_airtime_endpoint. */
  reason: string | null
  min: number
  max: number
  cost_pct: string
  provider: {
    id: number
    slug: string
    label: string
    is_enabled: boolean
  } | null
  sample_ngn: number
  networks: {
    id: number
    name: string
    code: string
    is_active: boolean
    service_key: string
    provider_network_id: string | null
    end_user_price: ApiMoney | null
    overrides: RowOverride[]
  }[]
}

export const getAirtimeOverview = (signal?: AbortSignal) =>
  api<AirtimeOverview>("/admin/data/airtime", { signal })
