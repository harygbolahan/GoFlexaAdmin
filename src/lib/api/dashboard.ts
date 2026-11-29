import { api, apiPage } from "./client"

/**
 * The admin dashboard (GET /admin/dashboard). All staff get order and sign-up
 * counts and the Needs attention numbers; revenue, profit and the split by
 * service come back for admins only (`can_see_money`). Days run midnight to
 * midnight in the business time zone.
 */

export type DashboardRange = "7d" | "30d" | "90d" | "all"

export interface ApiMoney {
  amount: string
  currency: string
}

/**
 * Naira the server worked out for a figure holding some of the old site's
 * sales: that part exact, the rest (if any: "approximate") at today's rate.
 */
export interface LocalMoney extends ApiMoney {
  approximate?: boolean
}

export interface Comparison<T> {
  current: T
  previous: T
}

export interface SeriesPoint {
  /** YYYY-MM-DD in the business time zone. */
  date: string
  orders: number
  /** Admins only. */
  revenue?: string
  profit?: string
}

export interface VerticalShare {
  vertical: string
  orders: number
  revenue: ApiMoney
  profit: ApiMoney
}

export interface Dashboard {
  range: DashboardRange
  days: number
  from: string
  to: string
  /** The zone the days are counted in; absent on an older server (UTC). */
  timezone?: string
  currency: string
  can_see_money: boolean
  totals: {
    orders: Comparison<number>
    new_users: Comparison<number>
    revenue?: Comparison<ApiMoney>
    profit?: Comparison<ApiMoney>
  }
  /** All-time headline numbers (the cards at the top). */
  overview: {
    total_users: number
    total_orders: number
    /** Customer sign-ups since midnight in the business time zone. */
    new_users_today: number
    /** All revenue ever, after refunds. Admins only. */
    total_revenue?: ApiMoney
    /** All profit ever (revenue less supplier cost). Admins only. */
    total_profit?: ApiMoney
    /** Every deposit credited to customer wallets, all time. Admins only. */
    total_wallet_funding?: ApiMoney
    /**
     * Sent to admins when the totals include the old site: their naira, or
     * null when the panel shows another currency.
     */
    local?: Partial<
      Record<
        "total_revenue" | "total_profit" | "total_wallet_funding",
        LocalMoney
      >
    > | null
  }
  series: SeriesPoint[]
  by_vertical?: VerticalShare[]
  attention: {
    orders_needs_review: number
    deposits_needs_review: number
    tickets_waiting: number
    replacements_open: number
  }
  /** Latest orders, newest first (amounts for admins only). */
  recent_orders: RecentOrder[]
  recent_deposits: RecentDeposit[]
  /** Admins only: what we hold for customers now. */
  customer_balances?: { total: ApiMoney; funded_wallets: number }
}

export interface RecentOrder {
  uuid: string
  description: string
  vertical: string
  status: string
  total_price?: ApiMoney
  created_at: string | null
  user: { id: number; username: string } | null
}

export interface RecentDeposit {
  id: number
  status: string
  gateway: string
  requested_amount?: ApiMoney
  usd_credited?: ApiMoney | null
  created_at: string | null
  user: { id: number; username: string } | null
}

export function getDashboard(range: DashboardRange, signal?: AbortSignal) {
  return api<Dashboard>("/admin/dashboard", { query: { range }, signal })
}

/* ---------------------------- Supplier balances ---------------------------- */

export type SupplierBalanceStatus = "ok" | "low" | "no_rate" | "unavailable"

export interface SupplierBalance {
  provider_id: number
  slug: string
  label: string
  vertical: string
  status: SupplierBalanceStatus
  balance: ApiMoney | null
  balance_usd: ApiMoney | null
  error: string | null
  checked_at: string
}

export interface SupplierBalances {
  threshold: ApiMoney
  low_count: number
  suppliers: SupplierBalance[]
}

/** Admins only. Each balance is a live supplier call, reused for a few minutes. */
export function getSupplierBalances(signal?: AbortSignal) {
  return api<SupplierBalances>("/admin/dashboard/supplier-balances", { signal })
}

/* -------------------------------- Audit log -------------------------------- */

export interface AuditEntry {
  id: number
  action: string
  actor: {
    id: number
    username: string
    full_name: string | null
    email: string
  } | null
  subject_type: string | null
  subject_id: string | null
  changes: Record<string, unknown> | null
  ip: string | null
  user_agent: string | null
  created_at: string
}

/** Admins only. The latest staff actions, newest first. */
export async function getRecentAudit(limit = 8, signal?: AbortSignal) {
  return (
    await apiPage<AuditEntry>("/admin/audit-logs", {
      query: { per_page: limit },
      signal,
    })
  ).data
}
