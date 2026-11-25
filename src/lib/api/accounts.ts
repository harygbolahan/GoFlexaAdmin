import { api, apiPage } from "./client"
import type { ApiMoney } from "./dashboard"
import type { BulkResult, RowOverride } from "./catalog"
import type { AdminProvider } from "./providers"

/**
 * Logs & accounts catalogue (admin-only): listings synced from the account
 * suppliers, our categories, and the mapping of supplier categories onto
 * ours. A listing's category is its own (set by an admin) or, when that is
 * empty, the one its supplier category is mapped to.
 */

/* --------------------------------- Listings -------------------------------- */

export interface RequiredField {
  key: string
  label: string
  type: string
  required: boolean
}

/** AdminAccountListingResource. */
export interface AccountListing {
  id: number
  provider_id: number
  supplier_listing_id: string
  service_key: string
  /** The supplier's title. */
  title: string
  display_title: string | null
  /** The supplier's category name, as synced. */
  supplier_category: string | null
  supplier_category_id: number | null
  /** Set by an admin; null follows the supplier category's mapping. */
  account_category_id: number | null
  /** The category it is sold under (own, else mapped), or null. */
  category_id: number | null
  cost_usd: ApiMoney
  /** Null: the supplier gives no stock figure. */
  stock: number | null
  min_qty: number
  /** False: the supplier delivers by hand, later. */
  is_instant: boolean
  required_fields: RequiredField[]
  /** Null: accounts.default_warranty_hours. */
  warranty_hours: number | null
  hidden: boolean
  /** The supplier still lists it (set by syncs, not by us). */
  is_active: boolean
  overrides: RowOverride[]
  synced_at: string | null
}

export type ListingSort =
  | "supplier"
  | "newest"
  | "oldest"
  | "cost_high"
  | "cost_low"
  | "stock_low"
  | "title"

export const LISTING_SORTS: { value: ListingSort; label: string }[] = [
  { value: "supplier", label: "By supplier" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "cost_high", label: "Cost: high to low" },
  { value: "cost_low", label: "Cost: low to high" },
  { value: "stock_low", label: "Lowest stock" },
  { value: "title", label: "Title A–Z" },
]

export interface ListingFilters {
  provider_id?: number
  /** A category id, or "none" for listings without one. */
  category?: number | "none"
  q?: string
  hidden?: boolean
  active?: boolean
  sort?: ListingSort
  page?: number
  per_page?: number
}

const bool = (v: boolean | undefined) =>
  v === undefined ? undefined : v ? 1 : 0

export async function listListings(f: ListingFilters, signal?: AbortSignal) {
  const page = await apiPage<AccountListing>("/admin/accounts/listings", {
    query: {
      provider_id: f.provider_id,
      category: f.category,
      q: f.q?.trim() || undefined,
      hidden: bool(f.hidden),
      active: bool(f.active),
      sort: f.sort && f.sort !== "supplier" ? f.sort : undefined,
      page: f.page,
      per_page: f.per_page,
    },
    signal,
  })
  const unmapped = Number(
    (page.meta as unknown as { unmapped?: number }).unmapped ?? 0
  )
  return { ...page, unmapped }
}

export interface ListingInput {
  /** Null goes back to the supplier's title. */
  display_title: string | null
  hidden: boolean
  /** Null follows the supplier category's mapping. */
  account_category_id: number | null
  /** Null uses the default warranty. */
  warranty_hours: number | null
}

export const updateListing = (id: number, change: Partial<ListingInput>) =>
  api<AccountListing>(`/admin/accounts/listings/${id}`, {
    method: "PATCH",
    body: change,
  })

export const bulkHideListings = (ids: number[], hidden: boolean) =>
  api<BulkResult>("/admin/accounts/listings/bulk", {
    method: "PATCH",
    body: { ids, hidden },
  })

/** What the sync request answered for one supplier. */
export interface ListingSyncRow {
  provider_id: number
  slug: string
  /**
   * queued: started in the background; running: it already was; skipped: no
   * keys. ok/failed only when the server runs jobs on the spot (local dev).
   */
  status: "queued" | "running" | "skipped" | "ok" | "failed"
  error?: string
}

/**
 * Starts a sync of every account supplier (or one) in the background and
 * returns at once: a big catalogue takes minutes. Follow it with
 * catalogSyncOf() on the suppliers.
 */
export const syncListings = (providerId?: number) =>
  api<ListingSyncRow[]>("/admin/accounts/sync", {
    method: "POST",
    body: providerId ? { provider_id: providerId } : {},
  })

/** A supplier's latest catalogue sync (provider meta `catalog_sync`). */
export interface CatalogSyncState {
  status: "queued" | "running" | "ok" | "failed"
  /** The last word from it: queued, a finished page, the end. */
  at: string
  started_at?: string
  /** Pages read so far, and how many there are, while running. */
  page?: number
  pages?: number | null
  error?: string
  synced?: number
  created?: number
  deactivated?: number
  categories?: number
  mapped?: number
  categories_created?: number
}

export function catalogSyncOf(
  p: Pick<AdminProvider, "meta">
): CatalogSyncState | null {
  const s = p.meta?.catalog_sync as CatalogSyncState | undefined
  return s && typeof s.status === "string" ? s : null
}

/**
 * Queued or running, and heard from lately. Mirrors the server: a running
 * sync reports after every page, a queued one is picked up within a minute,
 * so silence means it died or no worker is running.
 */
export function syncIsActive(s: CatalogSyncState | null): boolean {
  if (!s || (s.status !== "queued" && s.status !== "running")) return false
  const limitMinutes = s.status === "queued" ? 15 : 10
  return Date.now() - new Date(s.at).getTime() < limitMinutes * 60_000
}

/** "Syncing, page 3 of 12", "Queued"... or null when none is going. */
export function syncProgressText(s: CatalogSyncState | null): string | null {
  if (!syncIsActive(s)) return null
  if (s!.status === "queued") return "Queued"
  return s!.pages ? `Page ${s!.page ?? 0} of ${s!.pages}` : "Starting"
}

export const listingTitle = (l: AccountListing) => l.display_title ?? l.title

/**
 * Why a listing isn't sold, or null when it is. Mirrors
 * AccountListing::scopeListed plus the supplier checks; a supplier balance
 * too low for it is only known at purchase time.
 */
export function listingState(
  l: AccountListing,
  category: AccountCategory | undefined,
  supplier: AdminProvider | undefined
): string | null {
  if (!l.is_active) return "Removed by supplier"
  if (Number(l.cost_usd.amount) <= 0) return "No cost"
  if (l.hidden) return "Hidden"
  if (l.stock !== null && l.stock < l.min_qty)
    return l.stock === 0 ? "Out of stock" : "Below minimum"
  if (l.category_id === null) return "No category"
  if (category && !category.is_active) return "Category off"
  if (supplier && !supplier.is_enabled) return "Supplier off"
  if (supplier && !supplier.is_configured) return "Keys missing"
  return null
}

/* -------------------------------- Categories ------------------------------- */

/** AccountCategoryResource, with the admin counts. */
export interface AccountCategory {
  id: number
  name: string
  slug: string
  icon: string | null
  display_order: number
  is_active: boolean
  /** Listings their suppliers still list under it (shown or not). */
  listings?: number
  /** Supplier categories mapped onto it. */
  supplier_categories?: number
}

export interface CategoryInput {
  name: string
  /** Omit on create for one made from the name. */
  slug?: string
  icon: string | null
  display_order: number
  is_active: boolean
}

export const listAccountCategories = (signal?: AbortSignal) =>
  api<AccountCategory[]>("/admin/accounts/categories", { signal })

export const createAccountCategory = (input: CategoryInput) =>
  api<AccountCategory>("/admin/accounts/categories", {
    method: "POST",
    body: input,
  })

export const updateAccountCategory = (
  id: number,
  change: Partial<CategoryInput>
) =>
  api<AccountCategory>(`/admin/accounts/categories/${id}`, {
    method: "PATCH",
    body: change,
  })

/** What pointed at it becomes unmapped. */
export const deleteAccountCategory = (id: number) =>
  api<null>(`/admin/accounts/categories/${id}`, { method: "DELETE" })

/* ---------------------------- Supplier categories --------------------------- */

/** AccountSupplierCategoryResource. */
export interface SupplierCategory {
  id: number
  provider_id: number
  supplier_category_id: string
  supplier_name: string
  account_category_id: number | null
  listings: number
}

export const listSupplierCategories = (
  f: { provider_id?: number; unmapped?: boolean } = {},
  signal?: AbortSignal
) =>
  api<SupplierCategory[]>("/admin/accounts/category-mappings", {
    query: { provider_id: f.provider_id, unmapped: f.unmapped ? 1 : undefined },
    signal,
  })

/** Null unmaps it: its listings aren't sold until mapped or set by hand. */
export const mapSupplierCategory = (
  id: number,
  account_category_id: number | null
) =>
  api<SupplierCategory>(`/admin/accounts/category-mappings/${id}`, {
    method: "PATCH",
    body: { account_category_id },
  })
