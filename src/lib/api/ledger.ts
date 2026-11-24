import { apiPage, type Page } from "./client"
import type { ApiMoney } from "./dashboard"
import type { OrderUserSummary } from "./orders"
import type { LedgerEntry } from "./users"

/**
 * GET /admin/ledger (all staff): every wallet movement on the platform.
 * The money totals of the filtered set (`meta.totals`) are for admins only.
 */

export type LedgerSort = "newest" | "oldest" | "amount_high" | "amount_low"

export interface PlatformLedgerEntry extends LedgerEntry {
  user_id: number
  user?: OrderUserSummary | null
}

export interface LedgerFilters {
  q?: string
  /** One type or a comma list. */
  type?: string
  direction?: "credit" | "debit"
  vertical?: string
  user?: number
  from?: string
  to?: string
  sort?: LedgerSort
  page?: number
  per_page?: number
}

export interface LedgerMeta {
  can_see_totals: boolean
  totals?: { money_in: ApiMoney; money_out: ApiMoney; net: ApiMoney }
}

export const listLedger = (filters: LedgerFilters, signal?: AbortSignal) =>
  apiPage<PlatformLedgerEntry>("/admin/ledger", {
    query: { ...filters },
    signal,
  }) as Promise<
    Page<PlatformLedgerEntry> & {
      meta: Page<PlatformLedgerEntry>["meta"] & Partial<LedgerMeta>
    }
  >

/** Where a ledger entry's source opens in the console. */
export function ledgerSourceLink(e: LedgerEntry): string | null {
  if (!e.source_id) return null
  if (e.source_type === "order") return `/orders/${e.source_id}`
  if (e.source_type === "deposit") {
    const tail = String(e.source_id).replace(/-/g, "").slice(-8).toUpperCase()
    return `/deposits?q=${tail}`
  }
  return null
}
