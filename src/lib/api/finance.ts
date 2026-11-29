import { api, apiPage, type Page } from "./client"
import type { ApiMoney } from "./dashboard"
import type { OrderUserSummary } from "./orders"
import type { WalletInfo } from "./users"

/**
 * Deposits, wallets and the gateway webhook log (/admin/deposits,
 * /admin/wallets, /admin/payment-events). Staff list and open deposits and
 * wallets; stats, re-verify, reconcile and the webhook log are admin-only.
 */

export type DepositStatus =
  "pending" | "paid" | "underpaid" | "failed" | "expired" | "needs_review"

export type Gateway = "cryptomus" | "bachs" | "pocketfi" | "paymentpoint"

export const DEPOSIT_STATUSES: DepositStatus[] = [
  "pending",
  "paid",
  "underpaid",
  "needs_review",
  "failed",
  "expired",
]

export const DEPOSIT_STATUS_GROUPS: {
  key: string
  label: string
  statuses: DepositStatus[]
}[] = [
  {
    key: "attention",
    label: "Needs attention",
    statuses: ["pending", "needs_review", "underpaid"],
  },
  {
    key: "closed",
    label: "Failed or expired",
    statuses: ["failed", "expired"],
  },
]

export const GATEWAYS: { key: Gateway; label: string; note: string }[] = [
  { key: "cryptomus", label: "Cryptomus", note: "Crypto" },
  { key: "bachs", label: "Bachs", note: "Local" },
  { key: "pocketfi", label: "PocketFi", note: "Old bank accounts" },
  { key: "paymentpoint", label: "PaymentPoint", note: "Old bank accounts" },
]

export const gatewayLabel = (g: string) =>
  GATEWAYS.find((x) => x.key === g)?.label ?? g

export type DepositSort = "newest" | "oldest" | "amount_high" | "amount_low"

/** PaymentEventResource. `headers` reach admins only. */
export interface PaymentEvent {
  id: number
  deposit_id: number | null
  gateway: Gateway
  event_id: string | null
  event_type: string | null
  signature_valid: boolean
  result: string | null
  payload: Record<string, unknown> | null
  headers?: Record<string, unknown> | null
  ip: string | null
  processed_at: string | null
  created_at: string
}

/** AdminDepositResource. */
export interface AdminDeposit {
  id: number
  uuid: string
  user_id: number
  user?: OrderUserSummary | null
  gateway: Gateway
  status: DepositStatus
  requested: ApiMoney
  paid: ApiMoney | null
  credited: ApiMoney | null
  fee: ApiMoney | null
  /**
   * What the FX spread kept, in USD and in the currency the customer paid in,
   * with the market rate it was converted at. Null for a deposit in USD or one
   * credited before this was recorded.
   */
  spread?: { usd: ApiMoney; local: ApiMoney; market_rate: string } | null
  checkout_url: string | null
  address: string | null
  network: string | null
  expires_at: string | null
  created_at: string
  updated_at: string | null
  gateway_reference: string | null
  provider_status: string | null
  ledger_entry_id: number | null
  ledger_reference: string | null
  meta: Record<string, unknown> | null
  last_checked_at: string | null
  events?: PaymentEvent[]
}

export interface DepositFilters {
  q?: string
  status?: string
  gateway?: Gateway
  from?: string
  to?: string
  sort?: DepositSort
  page?: number
  per_page?: number
}

interface CreditedWindow {
  count: number
  credited: ApiMoney
  fees: ApiMoney
}

export interface DepositStats {
  last_7_days: CreditedWindow
  last_30_days: CreditedWindow
  pending: number
  needs_review: number
  underpaid_held: number
}

/** AdminWalletResource. */
export interface AdminWallet extends WalletInfo {
  id: number
  user_id: number
  user?: OrderUserSummary | null
  own_daily_limit: boolean
  entries_count?: number
  last_movement_at?: string | null
}

export type WalletSort = "balance" | "last_movement" | "newest"

export interface WalletFilters {
  q?: string
  funded?: 1
  sort?: WalletSort
  page?: number
  per_page?: number
}

export interface WalletStats {
  total_balance: ApiMoney
  wallets: number
  funded_wallets: number
  ledger_entries: number
  /** Signed totals by ledger type: credits positive, debits negative. */
  last_30_days: Record<string, { count: number; total: ApiMoney }>
}

export interface ReconcileReport {
  checked: number
  mismatched: number
  mismatches: {
    wallet_id: number
    user_id: number
    balance: string
    ledger_sum: string
    last_balance_after: string | null
    difference: string
  }[]
}

export type WebhookShow = "problems" | "unmatched" | "invalid" | "all"

export interface WebhookFilters {
  show?: WebhookShow
  gateway?: Gateway
  q?: string
  page?: number
  per_page?: number
}

/* --------------------------------- Deposits ------------------------------- */

export const listDeposits = (
  filters: DepositFilters,
  signal?: AbortSignal
): Promise<Page<AdminDeposit>> =>
  apiPage<AdminDeposit>("/admin/deposits", { query: { ...filters }, signal })

export const getDeposit = (id: number, signal?: AbortSignal) =>
  api<AdminDeposit>(`/admin/deposits/${id}`, { signal })

/** Asks the gateway again. Credits only if the gateway says it is paid. */
export const reverifyDeposit = (id: number) =>
  api<AdminDeposit>(`/admin/deposits/${id}/reverify`, { method: "POST" })

export const getDepositStats = (signal?: AbortSignal) =>
  api<DepositStats>("/admin/deposits/stats", { signal })

/* --------------------------------- Wallets -------------------------------- */

export const listWallets = (
  filters: WalletFilters,
  signal?: AbortSignal
): Promise<Page<AdminWallet>> =>
  apiPage<AdminWallet>("/admin/wallets", { query: { ...filters }, signal })

export const getWalletStats = (signal?: AbortSignal) =>
  api<WalletStats>("/admin/wallets/stats", { signal })

/** Compares every balance with its ledger. Changes nothing. */
export const reconcileWallets = () =>
  api<ReconcileReport>("/admin/wallets/reconcile", { method: "POST" })

/* --------------------------------- Webhooks ------------------------------- */

export const listWebhooks = (
  filters: WebhookFilters,
  signal?: AbortSignal
): Promise<Page<PaymentEvent>> =>
  apiPage<PaymentEvent>("/admin/payment-events", {
    query: { ...filters },
    signal,
  })

/* --------------------------------- Helpers -------------------------------- */

/** The tail of the uuid, as on orders. */
export const depositNumber = (uuid: string) =>
  uuid.replace(/-/g, "").slice(-8).toUpperCase()

/** Why a deposit is held, from meta.hold_reason. */
export const HOLD_REASONS: Record<string, string> = {
  underpaid_held:
    'Less than requested arrived and this gateway\'s "credit underpaid" setting is off, so nothing was credited.',
  amount_unknown:
    "The gateway didn't report how much arrived, so nothing was credited.",
  fx_rate_missing:
    "There is no FX rate for the currency that arrived. Add the rate, then re-verify to credit it.",
  fee_exceeds_amount:
    "The deposit fee would take the whole amount, so nothing was credited.",
}

/** What the backend allows, so the button can explain itself. */
export function reverifyBlockedBy(
  d: Pick<AdminDeposit, "ledger_entry_id" | "gateway_reference">,
  isAdmin: boolean
) {
  if (!isAdmin) return "Only admins can re-verify deposits."
  if (d.ledger_entry_id !== null) return "Already credited to the wallet."
  if (!d.gateway_reference)
    return "The gateway never created a payment for this deposit."
  return null
}
