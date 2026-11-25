import { api, apiPage, type Page } from "./client"
import type { SupplierBalance } from "./dashboard"
import type { OrderVertical } from "./orders"

/**
 * Suppliers (/admin/providers, admin-only): switch on or off, relabel,
 * reorder and read balances. API keys live in settings (or on the SMM panel).
 */

/** ProviderResource as the list and PATCH return it. */
export interface AdminProvider {
  id: number
  vertical: OrderVertical
  /** Real supplier, admins only. Customers see `label`. */
  slug: string
  label: string
  adapter: string
  is_enabled: boolean
  /** The keys the adapter needs are set. */
  is_configured: boolean
  display_order: number
  /** Pending, active or needs-review orders, still checked even when switched off. */
  open_orders_count: number
  /** Boosting rows only: the panel behind it. */
  smm_panel_id?: number | null
  /** Data rows only: the supplier publishes a plan list we can sync. */
  supports_plan_sync?: boolean
  /** Adapter bookkeeping, e.g. plans_synced_at / packages_synced_at. */
  meta?: Record<string, unknown> | null
  /** Calls to this supplier in the last 24 hours, and how many got no 2xx answer. */
  calls_24h?: number
  failed_calls_24h?: number
  last_call_at?: string | null
  updated_at: string | null
}

/** One row of a supplier's call log (never the query string or body). */
export interface SupplierCall {
  id: number
  method: string
  host: string
  path: string
  /** null: the supplier never answered (timeout, DNS, refused). */
  status: number | null
  duration_ms: number | null
  ok: boolean
  error: string | null
  created_at: string
}

export const listSupplierCalls = (
  id: number,
  query: { show?: "all" | "failed"; page?: number; per_page?: number },
  signal?: AbortSignal
) =>
  apiPage<SupplierCall>(`/admin/providers/${id}/calls`, {
    query,
    signal,
  }) as Promise<
    Page<SupplierCall> & {
      meta: Page<SupplierCall>["meta"] & {
        logging?: boolean
        keep_days?: number
      }
    }
  >

/** Drops cached prices, stock checks, the balance reading and login tokens. */
export const clearSupplierCache = (id: number) =>
  api<{ cleared: string[] }>(`/admin/providers/${id}/clear-cache`, {
    method: "POST",
  })

export const listAdminProviders = (signal?: AbortSignal) =>
  api<AdminProvider[]>("/admin/providers", { signal })

/** Accent colours a server card can have (the backend's UpdateProviderRequest::COLORS). */
export const SERVER_COLORS = [
  { key: "orange", label: "Orange", swatch: "bg-orange-500" },
  { key: "blue", label: "Blue", swatch: "bg-blue-500" },
  { key: "green", label: "Green", swatch: "bg-emerald-500" },
  { key: "purple", label: "Purple", swatch: "bg-violet-500" },
  { key: "pink", label: "Pink", swatch: "bg-pink-500" },
  { key: "red", label: "Red", swatch: "bg-red-500" },
  { key: "slate", label: "Grey", swatch: "bg-slate-600" },
] as const

export const updateProvider = (
  id: number,
  change: Partial<
    Pick<AdminProvider, "is_enabled" | "label" | "display_order">
  > & {
    /** Number servers: the line under the server's name on the customer's server list ("" clears it). */
    description?: string | null
    /** Number servers: the card's accent colour (null clears it). */
    color?: string | null
  }
) =>
  api<AdminProvider>(`/admin/providers/${id}`, {
    method: "PATCH",
    body: change,
  })

/** Reads the balance now (on or off) and refreshes the dashboard's reading. */
export const refreshProviderBalance = (id: number) =>
  api<SupplierBalance>(`/admin/providers/${id}/balance`, { method: "POST" })

/** One country 5SIM sells in, for the "countries sold" checklist. */
export interface FiveSimCountry {
  /** The name 5SIM's price list and purchases use, e.g. "england". */
  code: string
  name: string
  iso: string | null
  /** Switched on in numbers.fivesim_countries. */
  selected: boolean
  /** Services in the catalogue for it right now. */
  services: number
}

/** Every country 5SIM sells in (cached a day by the backend; `refresh` asks 5SIM again). */
export const listFiveSimCountries = (refresh = false, signal?: AbortSignal) =>
  api<FiveSimCountry[]>("/admin/numbers/fivesim-countries", {
    query: refresh ? { refresh: 1 } : undefined,
    signal,
  })

/** Queues a number catalogue sync: one server by slug, or all. */
export const syncNumberCatalog = (slug?: string) =>
  api<{ queued: boolean }>("/admin/numbers/sync", {
    method: "POST",
    body: slug ? { provider: slug } : {},
  })

/**
 * Which settings belong to one supplier: the group and the key prefix, e.g.
 * numbers.fivesim_*. Null for boosting, whose keys sit on the SMM panel.
 */
export function settingsScope(
  p: AdminProvider
): { group: string; prefix: string } | null {
  switch (p.vertical) {
    case "numbers":
      return { group: "numbers", prefix: `numbers.${p.slug}_` }
    case "data":
      return { group: "data", prefix: `data.${p.slug}_` }
    case "esim":
      return { group: "esim", prefix: `esim.${p.slug.replace(/_esim$/, "")}_` }
    case "logs":
      return { group: "accounts", prefix: `accounts.${p.slug}_` }
    case "boosting":
      return null
  }
}

/** Where a supplier's keys are set. */
export function keysLink(p: AdminProvider): string {
  switch (p.vertical) {
    case "numbers":
      return "/settings/numbers"
    case "data":
      return "/settings/data"
    case "esim":
      return "/settings/esim"
    case "logs":
      return "/settings/accounts"
    case "boosting":
      return p.smm_panel_id
        ? `/boosting/panels/${p.smm_panel_id}`
        : "/boosting/panels"
  }
}

/** The page that holds a supplier's catalogue and its sync, when there is one. */
export function catalogLink(
  p: AdminProvider
): { to: string; label: string } | null {
  switch (p.vertical) {
    case "data":
      return { to: "/data/plans", label: "Open data plans" }
    case "esim":
      return { to: "/esim/packages", label: "Open eSIM packages" }
    case "logs":
      return { to: "/accounts/listings", label: "Open account listings" }
    case "boosting":
      return {
        to: p.smm_panel_id
          ? `/boosting/panels/${p.smm_panel_id}`
          : "/boosting/panels",
        label: "Open the panel",
      }
    default:
      return null
  }
}

export const openOrdersLink = (p: AdminProvider) =>
  `/orders?vertical=${p.vertical}&provider=${p.id}&status=open`
