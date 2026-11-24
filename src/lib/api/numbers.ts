import { api, apiPage, type Page } from "./client"
import type { RowOverride } from "./catalog"
import type { ApiMoney } from "./dashboard"

/**
 * The admin numbers catalogue (admins only): every service in every country
 * on every number server. `hidden` is the admin's switch; `is_active` is
 * whether the supplier still offers it (set by the catalogue sync).
 */

export type NumberState = "all" | "sellable" | "hidden" | "inactive"
export type NumberSort =
  "name" | "cost_low" | "cost_high" | "country" | "stock_low"

export interface AdminNumberService {
  id: number
  provider: { id: number; slug: string; label: string; is_enabled: boolean }
  type: "verification" | "rental"
  service_code: string
  service_key: string
  name: string
  country_code: string | null
  country_name: string | null
  operator: string | null
  cost_usd: ApiMoney | null
  rental_durations: Record<string, string> | null
  end_user_price: ApiMoney | null
  stock: number | null
  is_active: boolean
  hidden: boolean
  synced_at: string | null
  overrides: RowOverride[]
}

export interface NumberFilters {
  provider?: number
  type?: "verification" | "rental"
  country?: string
  q?: string
  state?: NumberState
  sort?: NumberSort
  page?: number
  per_page?: number
}

export const listNumberServices = (
  filters: NumberFilters,
  signal?: AbortSignal
) =>
  apiPage<AdminNumberService>("/admin/numbers/services", {
    query: { ...filters },
    signal,
  }) as Promise<
    Page<AdminNumberService> & {
      meta: Page<AdminNumberService>["meta"] & { hidden_total?: number }
    }
  >

export const listNumberCountries = (provider?: number, signal?: AbortSignal) =>
  api<{ code: string; name: string }[]>("/admin/numbers/countries", {
    query: { provider },
    signal,
  })

export const setNumberHidden = (id: number, hidden: boolean) =>
  api<AdminNumberService>(`/admin/numbers/services/${id}`, {
    method: "PATCH",
    body: { hidden },
  })

/** By ids, or every row matching the list's filters (up to 5,000). */
export const bulkNumberHidden = (
  hidden: boolean,
  target:
    | { ids: number[] }
    | { filter: Omit<NumberFilters, "page" | "per_page" | "sort"> }
) =>
  api<{ changed: number; ids: number[] }>("/admin/numbers/services/bulk", {
    method: "PATCH",
    body: { hidden, ...target },
  })
