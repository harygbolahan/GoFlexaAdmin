import { api, apiPage } from "./client"
import type { ApiMoney } from "./dashboard"

/**
 * GET /admin/reports/profit?from=&to= (admins only): sales, refunds,
 * revenue, cost, profit and funding over any range of days in the business
 * time zone (up to 366), with the same number of days just before for
 * comparison. Airtime is its own service ("airtime") although it sells under
 * Data.
 */

export interface ProfitTotals {
  orders: number
  sales: ApiMoney
  refunds: ApiMoney
  revenue: ApiMoney
  cost: ApiMoney
  profit: ApiMoney
  funding?: ApiMoney
  deposits?: number
  /** Profit as % of revenue, one decimal; null with no revenue. */
  margin_pct: string | null
}

export interface ProfitRow extends ProfitTotals {
  service?: string
  provider_id?: number
  slug?: string | null
  label?: string | null
  vertical?: string | null
  service_key?: string
  description?: string
}

export interface ProfitPoint {
  date: string
  orders: number
  revenue: string
  cost: string
  profit: string
  funding: string
}

/**
 * What the FX spread kept on the deposits credited in the range. "display" is
 * in the admin display currency (null with no rate for it); deposits paid in
 * that currency count at the amount recorded, the rest at today's rate.
 * "estimated_deposits" were credited before the spread was recorded, so they
 * use today's spread.
 */
export interface SpreadProfit {
  usd: ApiMoney
  display: ApiMoney | null
  deposits: number
  estimated_deposits: number
}

export interface ProfitReport {
  from: string
  to: string
  days: number
  /** The zone the days are counted in; absent on an older server (UTC). */
  timezone?: string
  currency: string
  totals: ProfitTotals
  spread_profit: SpreadProfit
  previous: { from: string; to: string; totals: ProfitTotals }
  by_service: ProfitRow[]
  by_supplier: ProfitRow[]
  top_items: ProfitRow[]
  series: ProfitPoint[]
}

export const getProfitReport = (
  from: string,
  to: string,
  signal?: AbortSignal
) => api<ProfitReport>("/admin/reports/profit", { query: { from, to }, signal })

/** One order behind the totals. A fully refunded order costs and earns nothing. */
export interface ProfitOrder {
  uuid: string
  /** A vertical, or "airtime". */
  service: string
  description: string
  supplier: { slug: string; label: string }
  user: { id: number; username: string } | null
  sales: ApiMoney
  refunds: ApiMoney
  cost: ApiMoney
  profit: ApiMoney
  created_at: string
}

/** GET /admin/reports/profit/orders: the counted orders, newest first. */
export const listProfitOrders = (
  query: { from: string; to: string; page: number; per_page: number },
  signal?: AbortSignal
) => apiPage<ProfitOrder>("/admin/reports/profit/orders", { query, signal })
