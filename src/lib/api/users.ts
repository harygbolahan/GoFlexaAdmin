import { api, apiPage, apiWithMeta, type Page } from "./client"
import type { ApiMoney, AuditEntry } from "./dashboard"

/**
 * Admin user management (/admin/users/*). Who may call what follows the
 * backend's UserPolicy; see `permissions()` below.
 */

export type UserTier = "end_user" | "reseller" | "api_user"
export type UserStatus = "active" | "suspended"
export type UserRole = "admin" | "assistant" | "user"

/** AdminUserResource. */
export interface AdminUser {
  id: number
  uuid: string
  username: string
  full_name: string
  email: string
  email_verified: boolean
  phone: string | null
  tier: UserTier
  status: UserStatus
  roles: { is_admin: boolean; is_assistant: boolean }
  two_factor_enabled: boolean
  referral_code: string
  can_change_username: boolean
  last_login_at: string | null
  created_at: string
  daily_limit_usd: ApiMoney | null
  referred_by: number | null
  legacy_source: string | null
  legacy_id: string | null
  last_login_ip: string | null
  email_verified_at: string | null
  username_changed_at: string | null
  two_factor_confirmed_at: string | null
  /** On list rows and the detail view. */
  wallet_balance?: ApiMoney
  orders_count?: number
  deleted_at: string | null
  updated_at: string | null
}

/** GET /admin/users/{id}: the user plus UserInsights. */
export interface AdminUserDetail extends AdminUser {
  details: {
    stats: {
      orders_count: number
      spent: ApiMoney
      last_order_at: string | null
    }
    referrer: {
      id: number
      username: string
      full_name: string
      deleted: boolean
    } | null
    referrals: {
      referees_count: number
      rewards_paid: ApiMoney
      rewards_held: ApiMoney
    }
    access: {
      app_sessions: number
      developer_tokens: number
      telegram_linked: boolean
    }
  }
}

export const roleOf = (u: Pick<AdminUser, "roles">): UserRole =>
  u.roles.is_admin ? "admin" : u.roles.is_assistant ? "assistant" : "user"

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Admin",
  assistant: "Assistant",
  user: "Customer",
}

export const TIER_LABEL: Record<UserTier, string> = {
  end_user: "End user",
  reseller: "Reseller",
  api_user: "API user",
}

export const TIERS = Object.entries(TIER_LABEL).map(([key, label]) => ({
  key: key as UserTier,
  label,
}))

/* --------------------------------- Lists ---------------------------------- */

export type UserSort = "newest" | "oldest" | "last_login" | "balance"

export interface UserFilters {
  q?: string
  tier?: UserTier
  status?: UserStatus
  role?: UserRole
  trashed?: "with" | "only"
  /** USD; users without a wallet count as 0. */
  balance_below?: string
  balance_above?: string
  /** Signed in within this many days. */
  active_within_days?: number
  email_verified?: boolean
  sort?: UserSort
  page?: number
  per_page?: number
}

export function listUsers(
  filters: UserFilters,
  signal?: AbortSignal
): Promise<Page<AdminUser>> {
  return apiPage<AdminUser>("/admin/users", { query: { ...filters }, signal })
}

/** GET /admin/users/stats. The wallet figures come back for admins only. */
export interface UserStats {
  customers: number
  new_7d: number
  new_today: number
  suspended: number
  admins: number
  assistants: number
  deleted: number
  wallet_total?: ApiMoney
  wallets_with_balance?: number
}

export function getUserStats(signal?: AbortSignal) {
  return api<UserStats>("/admin/users/stats", { signal })
}

export function getUser(id: number, signal?: AbortSignal) {
  return api<AdminUserDetail>(`/admin/users/${id}`, { signal })
}

/* -------------------------------- Actions --------------------------------- */

export interface UserPatch {
  full_name?: string
  username?: string
  email?: string
  email_verified?: boolean
  phone?: string | null
  daily_limit_usd?: string | null
  is_assistant?: boolean
  referral_code?: string
  referred_by?: number | null
  can_change_username?: boolean
}

const user = (id: number) => `/admin/users/${id}`

export const updateUser = (id: number, patch: UserPatch) =>
  api<AdminUser>(user(id), { method: "PATCH", body: patch })

export const suspendUser = (id: number, reason: string | null) =>
  api<AdminUser>(`${user(id)}/suspend`, { method: "POST", body: { reason } })

export const unsuspendUser = (id: number) =>
  api<AdminUser>(`${user(id)}/unsuspend`, { method: "POST" })

export const changeTier = (id: number, tier: UserTier) =>
  api<AdminUser>(`${user(id)}/tier`, { method: "POST", body: { tier } })

export const resetTwoFactor = (id: number) =>
  api<AdminUser>(`${user(id)}/reset-2fa`, { method: "POST" })

export const restoreUser = (id: number) =>
  api<AdminUser>(`${user(id)}/restore`, { method: "POST" })

export const deleteUser = (id: number, reason: string | null) =>
  api<AdminUser>(user(id), { method: "DELETE", body: { reason } })

export const setPassword = (id: number, password: string) =>
  api<AdminUser>(`${user(id)}/password`, {
    method: "POST",
    body: { password, password_confirmation: password },
  })

export const sendPasswordReset = (id: number) =>
  api<{ sent: boolean }>(`${user(id)}/password-reset`, { method: "POST" })

export const signOutUser = (id: number) =>
  api<{ sessions_ended: number }>(`${user(id)}/sign-out`, { method: "POST" })

export const grantAdmin = (id: number, currentPassword: string) =>
  api<AdminUser>(`${user(id)}/admin`, {
    method: "POST",
    body: { current_password: currentPassword },
  })

export const revokeAdmin = (id: number, currentPassword: string) =>
  api<AdminUser>(`${user(id)}/admin`, {
    method: "DELETE",
    body: { current_password: currentPassword },
  })

/* -------------------------------- Wallet ---------------------------------- */

export const LEDGER_TYPES = [
  "deposit",
  "purchase",
  "refund",
  "upgrade",
  "bonus",
  "referral",
  "adjustment",
  "opening_balance",
  "fee",
] as const

export type LedgerType = (typeof LEDGER_TYPES)[number]

export interface LedgerEntry {
  id: number
  reference: string
  type: string
  amount: ApiMoney
  balance_after: ApiMoney
  description: string | null
  vertical: string | null
  created_at: string
  source_type: string | null
  source_id: string | number | null
  related_entry_id: number | null
  fx_rate: string | null
  meta: Record<string, unknown> | null
  created_by: number | null
}

export interface WalletInfo {
  balance: ApiMoney
  currency: string
  daily_limit: ApiMoney | null
  spent_today: ApiMoney
  remaining_today: ApiMoney | null
  updated_at: string | null
}

export interface WalletPage {
  wallet: WalletInfo
  entries: LedgerEntry[]
  meta: Page<LedgerEntry>["meta"]
}

export async function getWallet(
  id: number,
  query: {
    page?: number
    per_page?: number
    type?: string
    from?: string
    to?: string
  },
  signal?: AbortSignal
): Promise<WalletPage> {
  // The wallet endpoint wraps the page in {wallet, entries}, so it can't use apiPage.
  const res = await apiPage<unknown>(`/admin/wallets/${id}`, { query, signal })
  const data = res.data as unknown as {
    wallet: WalletInfo
    entries: LedgerEntry[]
  }
  return { wallet: data.wallet, entries: data.entries ?? [], meta: res.meta }
}

export const adjustWallet = (
  id: number,
  amount: string,
  reason: string,
  idempotencyKey: string
) =>
  api<{ entry: LedgerEntry; wallet: WalletInfo }>(
    `/admin/wallets/${id}/adjust`,
    {
      method: "POST",
      body: { amount, reason, idempotency_key: idempotencyKey },
    }
  )

/* ----------------------------- Orders, deposits, audit ---------------------- */

export interface AdminOrderRow {
  id: number
  uuid: string
  vertical: string
  server: string
  status: string
  description: string
  quantity: number
  total_price: ApiMoney
  refunded: ApiMoney | null
  /** Admins only. */
  margin?: ApiMoney
  provider: { id: number; slug: string; label: string }
  created_at: string
}

export interface AdminDepositRow {
  id: number
  uuid: string
  gateway: string
  status: string
  requested: ApiMoney
  paid: ApiMoney | null
  credited: ApiMoney | null
  fee: ApiMoney | null
  gateway_reference: string | null
  created_at: string
}

export const userOrders = (id: number, page: number, signal?: AbortSignal) =>
  apiPage<AdminOrderRow>("/admin/orders", {
    query: { user_id: id, page, per_page: 25 },
    signal,
  })

export const userDeposits = (id: number, page: number, signal?: AbortSignal) =>
  apiPage<AdminDepositRow>("/admin/deposits", {
    query: { user_id: id, page, per_page: 25 },
    signal,
  })

export const userAuditTrail = (
  id: number,
  page: number,
  signal?: AbortSignal
) =>
  apiPage<AuditEntry>(`${user(id)}/audit-logs`, {
    query: { page, per_page: 25 },
    signal,
  })

/* ------------------------------ Permissions ------------------------------- */

/**
 * What the signed-in staff member may do to this user, mirroring UserPolicy,
 * so buttons that would only get a 403 are not shown.
 */
export function permissions(
  target: AdminUser,
  actor: { isAdmin: boolean; uuid?: string }
) {
  const self = actor.uuid === target.uuid
  const targetRole = roleOf(target)
  const deleted = target.deleted_at !== null
  const admin = actor.isAdmin
  return {
    self,
    edit: admin,
    changeTier: admin,
    suspend:
      !self && targetRole !== "admin" && (admin || targetRole === "user"),
    unsuspend: admin && !self,
    resetTwoFactor: admin && !self,
    restore: admin,
    delete: admin && !self && targetRole !== "admin" && !deleted,
    manageAccess: admin && !self,
    manageAdmin: admin && !self,
    adjustWallet: admin && !self,
    auditTrail: admin,
  }
}

/** A customer's developer API token, as staff see it (never the secret). */
export interface DeveloperToken {
  id: number
  name: string
  abilities: ("dev:read" | "dev:orders")[]
  /** null = any IP. */
  allowed_ips: string[] | null
  last_used_at: string | null
  expires_at: string | null
  created_at: string
}

export const ABILITY_LABEL: Record<string, string> = {
  "dev:read": "Read",
  "dev:orders": "Orders",
}

/** All staff may list; `can_revoke` is true for admins (never on themselves). */
export const userDeveloperTokens = (id: number, signal?: AbortSignal) =>
  apiWithMeta<DeveloperToken[], { can_revoke: boolean }>(
    `${user(id)}/developer-tokens`,
    { signal }
  )

export const revokeDeveloperToken = (id: number, tokenId: number) =>
  api<{ revoked: number }>(`${user(id)}/developer-tokens/${tokenId}`, {
    method: "DELETE",
  })

export const revokeAllDeveloperTokens = (id: number) =>
  api<{ revoked: number }>(`${user(id)}/developer-tokens`, { method: "DELETE" })
