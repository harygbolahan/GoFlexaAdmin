import { api } from "./client"
import type { ApiMoney } from "./dashboard"

/**
 * GET /admin/search?q= (all staff): up to five matches of each kind, using
 * each list's own `q` filter, so every result is also on the full list.
 */

interface SearchUser {
  id: number
  username: string
  email: string
  full_name: string | null
  deleted: boolean
}

export interface UserHit extends SearchUser {
  role: "admin" | "assistant" | "user"
  status: string
}

export interface OrderHit {
  uuid: string
  description: string
  status: string
  vertical: string
  total_price: ApiMoney
  created_at: string | null
  user: SearchUser | null
}

export interface DepositHit {
  id: number
  uuid: string
  status: string
  gateway: string
  requested_amount: ApiMoney
  created_at: string | null
  user: SearchUser | null
}

export interface TicketHit {
  uuid: string
  subject: string
  status: string
  created_at: string | null
  user: SearchUser | null
}

export interface SearchResults {
  users: UserHit[]
  orders: OrderHit[]
  deposits: DepositHit[]
  tickets: TicketHit[]
}

export const searchConsole = (q: string, signal?: AbortSignal) =>
  api<SearchResults>("/admin/search", { query: { q }, signal })
