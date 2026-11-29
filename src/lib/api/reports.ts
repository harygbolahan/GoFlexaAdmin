import { api, apiPage } from "./client"
import type { ApiMoney, LocalMoney } from "./dashboard"
import type { OrderUserSummary } from "./orders"

/**
 * GET /admin/reports/profit?from=&to= (admins only): sales, refunds,
 * revenue, cost, profit and funding over any range of days in the business
 * time zone (up to 366), with the same number of days just before for
 * comparison. Airtime is its own service ("airtime") although it sells under
 * Data.
 *
 * Once the old site's export is imported, its sales and deposits are added in.
 * A row holding some of them has "old" and "local" (its naira).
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
  old?: boolean
  local?: LocalAmounts | null
}

export type LocalAmounts = Partial<
  Record<
    "sales" | "refunds" | "revenue" | "cost" | "profit" | "funding",
    LocalMoney
  >
>

export interface ProfitRow extends ProfitTotals {
  service?: string
  /** Null for the old site's suppliers. */
  provider_id?: number | null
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
  /** The old site's share of the totals; null when there is none. */
  old?: { orders: number; deposits: number; ngn_per_usd: string } | null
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

/** One calendar month, "YYYY-MM". */
export interface ProfitMonth extends ProfitTotals {
  month: string
}

/** GET /admin/reports/profit/months: every month so far, newest first. */
export const getProfitMonths = (signal?: AbortSignal) =>
  api<{ months: ProfitMonth[] }>("/admin/reports/profit/months", { signal })

/** One order behind the totals. A fully refunded order costs and earns nothing. */
export interface ProfitOrder {
  uuid: string
  /** A vertical, or "airtime". */
  service: string
  description: string
  supplier: { slug: string | null; label: string }
  user: { id: number; username: string } | null
  /** From the old site: it has no order page here. */
  old?: boolean
  /** Old orders only: the customer's name there, and the exact naira. */
  username?: string | null
  local?: LocalAmounts | null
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

/*
 * GET /admin/reports/users?from=&to= (admins only): visitors, new users,
 * logins and active customers over days in the business time zone. Visitors,
 * logins and active users are null on days before counting began.
 */

export interface TrafficTotals {
  new_users: number
  /** Accounts the import created, by the day they signed up on the old site. */
  imported_users: number
  /** Each browser once over the whole range. */
  visitors: number | null
  /** Each browser once per day. */
  visits: number | null
  logins: number | null
  people_signed_in: number | null
  active_users: number | null
  /** Sign-ups from counted browsers, per visitor. */
  signup_rate_pct: string | null
}

export interface TrafficDay {
  date: string
  visitors: number | null
  new_users: number
  imported_users: number
  logins: number | null
  active_users: number | null
  signup_rate_pct: string | null
}

export interface TrafficReport {
  from: string
  to: string
  days: number
  timezone: string
  /** The first day anything was counted; null before that. */
  counting_since: string | null
  totals: TrafficTotals
  /** The new users who signed up on this site, and what they have done since. */
  analysis: {
    new_users: number
    verified: number
    funded: number
    ordered: number
    referred: number
  }
  /** "unrecorded" holds sign-ups whose browser wasn't counted. */
  sources: { source: string; visits: number; sign_ups: number }[]
  series: TrafficDay[]
}

export const getTrafficReport = (
  from: string,
  to: string,
  signal?: AbortSignal
) => api<TrafficReport>("/admin/reports/users", { query: { from, to }, signal })

export interface SignUp extends OrderUserSummary {
  created_at: string
  imported: boolean
  verified: boolean
  funded: boolean
  ordered: boolean
  referred: boolean
  source: string | null
}

export interface SignIn extends OrderUserSummary {
  logins: number
  last_login_at: string
}

interface DaysQuery {
  from: string
  to: string
  page: number
  per_page: number
}

export const listSignUps = (query: DaysQuery, signal?: AbortSignal) =>
  apiPage<SignUp>("/admin/reports/users/sign-ups", {
    query: { ...query },
    signal,
  })

export const listSignIns = (query: DaysQuery, signal?: AbortSignal) =>
  apiPage<SignIn>("/admin/reports/users/logins", {
    query: { ...query },
    signal,
  })
