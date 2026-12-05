import * as React from "react"
import { api, apiPage } from "./client"
import type { ApiMoney } from "./dashboard"
import type { OrderUserSummary } from "./orders"

/**
 * Warranty claims on delivered accounts (/admin/accounts/replacements, all
 * staff). A claim is open → (supplier_pending) → replaced, refunded or
 * rejected. Settling one tells the buyer, with the message to them; the
 * note stays with staff. The account itself never comes with a claim.
 */

export type ReplacementStatus =
  "open" | "supplier_pending" | "replaced" | "refunded" | "rejected"

export type ReplacementAction =
  "supplier_pending" | "replace" | "refund" | "reject"

export const REPLACEMENT_STATUS_LABEL: Record<ReplacementStatus, string> = {
  open: "Open",
  supplier_pending: "Waiting on supplier",
  replaced: "Replaced",
  refunded: "Refunded",
  rejected: "Rejected",
}

/** ReplacementRequestResource. */
export interface Replacement {
  id: number
  order_uuid: string
  order_description: string | null
  order_quantity: number
  /** What a refund returns: one account's price. */
  unit_price: ApiMoney
  warranty_until: string | null
  provider_id: number
  provider: { id: number; slug: string; label: string } | null
  supplier_order_ref: string | null
  credential_id: number
  credential_position: number
  credential_status: "delivered" | "reported" | "replaced" | "refunded"
  user_id: number
  user?: OrderUserSummary | null
  reason: string
  status: ReplacementStatus
  /** Staff only. */
  admin_note: string | null
  /** Shown to the buyer once the claim is settled. */
  customer_message: string | null
  resolved_by: number | null
  resolved_by_name?: string | null
  resolved_at: string | null
  created_at: string
}

export const isOpenClaim = (r: Replacement) =>
  r.status === "open" || r.status === "supplier_pending"

/** Chip value → status query (comma list, "all", or open by default). */
export type ReplacementView = "waiting" | ReplacementStatus | "all"

export const REPLACEMENT_VIEWS: { value: ReplacementView; label: string }[] = [
  { value: "waiting", label: "Waiting" },
  { value: "open", label: "Open" },
  { value: "supplier_pending", label: "Waiting on supplier" },
  { value: "replaced", label: "Replaced" },
  { value: "refunded", label: "Refunded" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
]

export interface ReplacementFilters {
  view?: ReplacementView
  q?: string
  sort?: "queue" | "newest" | "oldest"
  page?: number
  per_page?: number
}

export async function listReplacements(
  f: ReplacementFilters,
  signal?: AbortSignal
) {
  const page = await apiPage<Replacement>("/admin/accounts/replacements", {
    query: {
      status: !f.view || f.view === "waiting" ? undefined : f.view,
      q: f.q?.trim() || undefined,
      sort: f.sort && f.sort !== "queue" ? f.sort : undefined,
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })
  const canRefund =
    (page.meta as unknown as { can_refund?: boolean }).can_refund !== false
  return { ...page, canRefund }
}

/**
 * One claim and whether this staff member may refund. There's no single-claim
 * endpoint, so it's found by its order (the list searches by order UUID).
 */
export async function getReplacement(
  id: number,
  orderUuid: string,
  signal?: AbortSignal
): Promise<{ claim: Replacement | null; canRefund: boolean }> {
  const page = await listReplacements(
    { view: "all", q: orderUuid, per_page: 100 },
    signal
  )
  return {
    claim: page.data.find((r) => r.id === id) ?? null,
    canRefund: page.canRefund,
  }
}

export interface ResolveInput {
  action: ReplacementAction
  /** The replacement account, for "replace". */
  account?: string
  /** Staff only. */
  note?: string | null
  /** For the buyer; required to reject. */
  message?: string | null
}

export const resolveReplacement = (id: number, input: ResolveInput) =>
  api<Replacement>(`/admin/accounts/replacements/${id}/resolve`, {
    method: "POST",
    body: input,
  })

/* --------------------------- Shared "waiting" count ------------------------ */

export interface ReplacementStats {
  open: number
  supplier_pending: number
  /** open + supplier_pending: the sidebar badge. */
  waiting: number
  last_30_days: { replaced: number; refunded: number; rejected: number }
  /** This staff member may settle a claim with a refund. */
  can_refund: boolean
}

export const getReplacementStats = (signal?: AbortSignal) =>
  api<ReplacementStats>("/admin/accounts/replacements/stats", { signal })

const CHANGED = "goflexa:replacements-changed"

/** Tell the sidebar badge (and any open list) that the queue changed. */
export const announceReplacementChange = () =>
  window.dispatchEvent(new Event(CHANGED))

/**
 * The queue counts, refreshed every minute and whenever this tab settles a
 * claim. null until the first answer.
 */
export function useReplacementStats(
  intervalMs = 60_000
): ReplacementStats | null {
  const [stats, setStats] = React.useState<ReplacementStats | null>(null)
  React.useEffect(() => {
    let ctrl = new AbortController()
    const load = () => {
      ctrl.abort()
      ctrl = new AbortController()
      getReplacementStats(ctrl.signal)
        .then(setStats)
        .catch(() => {})
    }
    load()
    const id = window.setInterval(load, intervalMs)
    window.addEventListener(CHANGED, load)
    return () => {
      ctrl.abort()
      window.clearInterval(id)
      window.removeEventListener(CHANGED, load)
    }
  }, [intervalMs])
  return stats
}
