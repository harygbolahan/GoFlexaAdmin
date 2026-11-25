import * as React from "react"
import { api, apiPage } from "./client"
import type { ApiMoney } from "./dashboard"
import type { OrderUserSummary } from "./orders"

/**
 * Requests for developer API access (/admin/api-access, admins only). A
 * customer with the minimum wallet balance asks; approving moves them to
 * the API tier, rejecting needs a message, and approved access can later
 * be revoked (tier restored, tokens revoked). Each decision notifies the
 * customer with the message; the note stays with staff.
 */

export type ApiAccessStatus = "pending" | "approved" | "rejected" | "revoked"

export const API_ACCESS_STATUS_LABEL: Record<ApiAccessStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  revoked: "Revoked",
}

/** AdminApiAccessRequestResource. */
export interface ApiAccessRequest {
  id: number
  status: ApiAccessStatus
  user_id: number
  user: OrderUserSummary
  user_tier: "end_user" | "reseller" | "api_user"
  /** Their wallet balance now. */
  user_balance?: ApiMoney
  user_orders?: number
  use_case: string
  website: string | null
  expected_volume: string | null
  /** What they held when they asked, and the minimum that applied then. */
  balance_at_request: ApiMoney
  min_balance: ApiMoney
  /** The tier restored on revoke. */
  from_tier: string | null
  /** Staff only. */
  admin_note: string | null
  /** Shown to the customer. */
  customer_message: string | null
  decided_by: number | null
  decided_by_name?: string | null
  decided_at: string | null
  created_at: string
}

/** Chip value → status query (pending by default). */
export type ApiAccessView = "pending" | ApiAccessStatus | "all"

export const API_ACCESS_VIEWS: { value: ApiAccessView; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "revoked", label: "Revoked" },
  { value: "all", label: "All" },
]

export interface ApiAccessFilters {
  view?: ApiAccessView
  q?: string
  sort?: "queue" | "newest" | "oldest"
  page?: number
  per_page?: number
}

export async function listApiAccess(
  f: ApiAccessFilters,
  signal?: AbortSignal
) {
  const page = await apiPage<ApiAccessRequest>("/admin/api-access", {
    query: {
      status: !f.view || f.view === "pending" ? undefined : f.view,
      q: f.q?.trim() || undefined,
      sort: f.sort && f.sort !== "queue" ? f.sort : undefined,
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })
  const minBalance = (page.meta as unknown as { min_balance?: ApiMoney })
    .min_balance
  return { ...page, minBalance }
}

export type ApiAccessDecision = "approve" | "reject" | "revoke"

export interface DecideInput {
  /** Staff only. */
  note?: string | null
  /** For the customer; required to reject. */
  message?: string | null
}

export const decideApiAccess = (
  id: number,
  decision: ApiAccessDecision,
  input: DecideInput
) =>
  api<ApiAccessRequest>(`/admin/api-access/${id}/${decision}`, {
    method: "POST",
    body: input,
  })

/* --------------------------- Shared "pending" count ------------------------ */

export interface ApiAccessStats {
  /** The sidebar badge. */
  pending: number
  approved: number
  rejected: number
  revoked: number
  last_30_days: { approved: number; rejected: number; revoked: number }
  min_balance: ApiMoney
}

export const getApiAccessStats = (signal?: AbortSignal) =>
  api<ApiAccessStats>("/admin/api-access/stats", { signal })

const CHANGED = "goflexa:api-access-changed"

/** Tell the sidebar badge (and any open list) that the queue changed. */
export const announceApiAccessChange = () =>
  window.dispatchEvent(new Event(CHANGED))

/**
 * The queue counts, refreshed every minute and whenever this tab decides a
 * request. Admin-only endpoint, so pass enabled=false for assistants.
 * null until the first answer.
 */
export function useApiAccessStats(
  enabled = true,
  intervalMs = 60_000
): ApiAccessStats | null {
  const [stats, setStats] = React.useState<ApiAccessStats | null>(null)
  React.useEffect(() => {
    if (!enabled) return
    let ctrl = new AbortController()
    const load = () => {
      ctrl.abort()
      ctrl = new AbortController()
      getApiAccessStats(ctrl.signal)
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
  }, [enabled, intervalMs])
  return stats
}
