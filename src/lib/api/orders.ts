import { api, apiPage, apiWithMeta, type Page } from "./client"
import type { ApiMoney } from "./dashboard"

/**
 * Staff order tools (/admin/orders/*). Everyone on staff can list, open and
 * recheck orders; refund, manual completion, credentials, eSIM profiles and
 * money (cost, margin, pricing) are admin-only.
 */

export type OrderStatus =
  | "pending"
  | "active"
  | "completed"
  | "cancelled"
  | "refunded"
  | "failed"
  | "needs_review"

export type OrderActor = "system" | "user" | "admin" | "webhook" | "cron"

export type OrderVertical = "numbers" | "boosting" | "data" | "esim" | "logs"

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "active",
  "needs_review",
  "completed",
  "failed",
  "cancelled",
  "refunded",
]

/** Filter presets that pick several statuses at once. */
export const STATUS_GROUPS: {
  key: string
  label: string
  statuses: OrderStatus[]
}[] = [
  {
    key: "open",
    label: "Open (pending, active, review)",
    statuses: ["pending", "active", "needs_review"],
  },
  {
    key: "problems",
    label: "Failed, cancelled or refunded",
    statuses: ["failed", "cancelled", "refunded"],
  },
]

export type OrderSort = "newest" | "oldest" | "total_high" | "total_low"

export interface OrderUserSummary {
  id: number
  username: string
  email: string
  full_name: string
  deleted: boolean
}

/** AdminOrderResource, as a list row. */
export interface AdminOrder {
  id: number
  uuid: string
  user_id: number
  user?: OrderUserSummary | null
  vertical: OrderVertical
  server: string
  description: string
  status: OrderStatus
  quantity: number
  unit_price: ApiMoney
  total_price: ApiMoney
  refunded: ApiMoney | null
  expires_at: string | null
  refundable_until: string | null
  completed_at: string | null
  cancelled_at: string | null
  refunded_at: string | null
  created_at: string
  provider: { id: number; slug: string; label: string; is_enabled: boolean }
  /** The buyer's level key then. Orders from before levels carry the old tier. */
  tier_at_purchase: string
  service_key: string
  input: Record<string, unknown> | null
  can_see_money: boolean
  /** Admins only. */
  cost_usd?: ApiMoney
  margin?: ApiMoney
  pricing?: PricingBreakdown | null
  provider_reference: string | null
  client_reference: string | null
  idempotency_key: string | null
  failure_reason: string | null
  check_attempts: number
  next_check_at: string | null
  purchase_reference: string | null
  refund_entry_id: number | null
  updated_at: string | null
}

export interface PricingBreakdown {
  vertical?: string
  service_key?: string
  /** The buyer's level key; absent on orders from before levels. */
  level?: string | null
  discount_pct?: string
  /** The price before the level discount. */
  base_price?: string
  cost?: string
  cost_currency?: string
  fx_rate?: string | null
  cost_usd?: string
  markup_type?: string
  markup_value?: string
  override_id?: number | null
  min_margin_applied?: boolean
  price?: string
  quoted_at?: string
  expires_at?: string
  quantity?: number
  [key: string]: unknown
}

export interface OrderEvent {
  id: number
  from_status: OrderStatus | null
  to_status: OrderStatus
  actor: OrderActor
  actor_id: number | null
  actor_name?: string | null
  note: string | null
  data: Record<string, unknown> | null
  created_at: string
}

/**
 * One call made to the supplier for this order (admins only). `request` and
 * `response` hold what was sent and answered with keys removed and long
 * answers cut; they are null for eSIM and account orders, for calls that
 * never got an answer, and when the setting is off (Settings → Orders).
 */
export interface OrderSupplierCall {
  id: number
  method: string
  host: string
  path: string
  /** null: the supplier never answered. */
  status: number | null
  duration_ms: number | null
  ok: boolean
  error: string | null
  request: string | null
  response: string | null
  created_at: string
}

/* Vertical details, as the handlers return them for staff. */

export interface NumberDetails {
  type: string
  service: string | null
  country: string | null
  operator: string | null
  phone_number: string | null
  rental_days: number | null
  area_code: string | null
  carrier: string | null
  messages: {
    code: string | null
    text: string | null
    received_at: string
    source?: string
  }[]
  cancellable_from: string | null
  service_code?: string | null
  last_status_raw?: string | null
}

export interface BoostDetails {
  service: string | null
  category: string | null
  type: string | null
  link: string | null
  quantity: number | null
  fields: Record<string, unknown>
  start_count: number | null
  remains: number | null
  panel_status: string | null
  refill: {
    supported: boolean
    available: boolean
    last_requested_at: string | null
  }
  cancel: {
    supported: boolean
    available: boolean
    requested_at: string | null
  }
  panel_service_id?: string | number | null
  refill_id?: string | null
}

export interface DataDetails {
  network: string | null
  phone: string | null
  plan: string | null
  plan_type: string | null
  size_mb: number | null
  validity_days: number | null
  prefix_matches: boolean
  provider_plan_id?: string | number | null
  provider_network_id?: string | number | null
  provider_request_id?: string | null
  provider_status_raw?: string | null
  provider_message?: string | null
}

export interface EsimDetails {
  package: string | null
  region: string | null
  countries: string[]
  data_mb: number | null
  validity_days: number | null
  profile_ready: boolean
  profile_status: string
  iccid: string | null
  smdp_address: string | null
  package_code?: string | null
  provider_profile_status?: string | null
}

export type CredentialStatus =
  "delivered" | "reported" | "replaced" | "refunded"

export interface AccountDetails {
  listing: string | null
  /** The supplier's full text, including the steps to log in. */
  description?: string | null
  quantity: number
  delivered: number
  warranty_until: string | null
  under_warranty: boolean
  credentials: {
    id: number
    position: number
    status: CredentialStatus
    replaced_by: number | null
    can_report: boolean
  }[]
  supplier_listing_id?: string | number | null
  supplier_order_ref?: string | null
  field_keys?: string[]
}

/** GET /admin/orders/{uuid}: the row plus details and the event log. */
export interface AdminOrderDetail extends AdminOrder {
  details: Record<string, unknown>
  events: OrderEvent[]
  /** Admins only: absent for assistants. */
  supplier_calls?: OrderSupplierCall[]
}

export interface OrderFilters {
  q?: string
  status?: string
  vertical?: OrderVertical
  provider_id?: number
  user_id?: number
  sort?: OrderSort
  page?: number
  per_page?: number
}

export interface ProviderOption {
  id: number
  vertical: OrderVertical
  slug: string
  label: string
  is_enabled: boolean
}

export interface RevealedCredential {
  id: number
  position: number
  status: CredentialStatus
  replaced_by: number | null
  raw: string
  fields: { label: string; value: string }[]
}

export interface EsimProfile {
  order_uuid: string
  iccid: string | null
  smdp_address: string
  activation_code: string
  qr_payload: string | null
  qr_url: string | null
  profile_status: string | null
}

const order = (uuid: string) => `/admin/orders/${uuid}`

export function listOrders(
  filters: OrderFilters,
  signal?: AbortSignal
): Promise<Page<AdminOrder>> {
  return apiPage<AdminOrder>("/admin/orders", { query: { ...filters }, signal })
}

export function getOrder(uuid: string, signal?: AbortSignal) {
  return api<AdminOrderDetail>(order(uuid), { signal })
}

/** Queues a supplier check; the result lands a moment later (202). */
export function recheckOrder(uuid: string) {
  return api<AdminOrderDetail>(`${order(uuid)}/recheck`, { method: "POST" })
}

/** Queues a supplier check for up to 50 orders; finished ones come back in `skipped`. */
export function bulkRecheck(uuids: string[]) {
  return api<{ queued: string[]; skipped: { uuid: string; status: string }[] }>(
    "/admin/orders/recheck",
    { method: "POST", body: { uuids } }
  )
}

export function refundOrder(uuid: string, reason: string) {
  return api<AdminOrderDetail>(`${order(uuid)}/refund`, {
    method: "POST",
    body: { reason },
  })
}

export function completeOrder(
  uuid: string,
  reason: string,
  payload?: Record<string, unknown>
) {
  return api<AdminOrderDetail>(`${order(uuid)}/complete`, {
    method: "POST",
    body:
      payload && Object.keys(payload).length ? { reason, payload } : { reason },
  })
}

/** Audited as account_credentials.viewed. */
export function revealCredentials(uuid: string) {
  return api<RevealedCredential[]>(`/admin/accounts/orders/${uuid}/credentials`)
}

/** Audited as esim_profile.viewed. */
export function revealEsimProfile(uuid: string) {
  return api<EsimProfile>(`/admin/esim/orders/${uuid}/profile`)
}

/** Admins only: every supplier, for the list filter. */
export function listProviders(signal?: AbortSignal) {
  return api<ProviderOption[]>("/admin/providers", { signal })
}

/* --------------------------------- Helpers -------------------------------- */

/** Ordered uuids share their leading characters, so the tail tells orders apart. */
export const orderNumber = (uuid: string) =>
  uuid.replace(/-/g, "").slice(-8).toUpperCase()

export const amount = (m: ApiMoney | null | undefined) => Number(m?.amount ?? 0)

/** What the backend allows, so buttons can explain themselves. */
export function orderActions(
  o: Pick<AdminOrder, "status" | "refund_entry_id">,
  isAdmin: boolean
) {
  const checkable = ["pending", "active", "needs_review"].includes(o.status)
  const refundable =
    o.refund_entry_id === null &&
    ["active", "needs_review", "failed", "cancelled"].includes(o.status)
  const completable = ["active", "needs_review"].includes(o.status)

  return {
    recheck: checkable
      ? null
      : "Only pending, active or in-review orders can be checked with the supplier.",
    refund: !isAdmin
      ? "Only admins can refund orders."
      : o.refund_entry_id !== null
        ? "This order has already been refunded."
        : o.status === "completed"
          ? "Completed orders can't be refunded."
          : o.status === "pending"
            ? "Wait until the supplier answers, or recheck it."
            : refundable
              ? null
              : "This order can't be refunded.",
    complete: !isAdmin
      ? "Only admins can complete orders by hand."
      : completable
        ? null
        : "Only active or in-review orders can be marked complete.",
  }
}

export interface SupplierLookup {
  outcome: string
  reason: string | null
  delivered: number
  expected: number
}

/**
 * Asks the supplier about an account order again, read-only: the answer is
 * logged in the order's timeline with the delivered accounts blanked, and
 * nothing about the order changes. Audited as account_order.supplier_lookup.
 */
export function lookupAtSupplier(uuid: string) {
  return apiWithMeta<AdminOrderDetail, { lookup: SupplierLookup }>(
    `/admin/accounts/orders/${uuid}/supplier-lookup`,
    { method: "POST" }
  )
}
