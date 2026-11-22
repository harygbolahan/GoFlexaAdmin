import { api } from "./client"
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
  updated_at: string | null
}

export const listAdminProviders = (signal?: AbortSignal) =>
  api<AdminProvider[]>("/admin/providers", { signal })

export const updateProvider = (
  id: number,
  change: Partial<Pick<AdminProvider, "is_enabled" | "label" | "display_order">>
) =>
  api<AdminProvider>(`/admin/providers/${id}`, {
    method: "PATCH",
    body: change,
  })

/** Reads the balance now (on or off) and refreshes the dashboard's reading. */
export const refreshProviderBalance = (id: number) =>
  api<SupplierBalance>(`/admin/providers/${id}/balance`, { method: "POST" })

/** Queues a number catalogue sync: one server by slug, or all. */
export const syncNumberCatalog = (slug?: string) =>
  api<{ queued: boolean }>("/admin/numbers/sync", {
    method: "POST",
    body: slug ? { provider: slug } : {},
  })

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
