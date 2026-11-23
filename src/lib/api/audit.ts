import { api, apiPage } from "@/lib/api/client"
import type { AuditEntry } from "@/lib/api/dashboard"

export type { AuditEntry }

/*
 * The audit log (/admin/audit-logs), admins only. Append-only: entries are
 * never edited, and secrets are stored masked.
 */

export type AuditSort = "newest" | "oldest"

export interface AuditFilters {
  /** Part of the action, the exact subject id, or the actor's username/name/email. */
  q?: string
  /** "system" = entries with no actor (CLI and automatic changes). */
  actor?: "system"
  actor_id?: number
  action?: string
  /** "user" = every "user.*" action. */
  action_group?: string
  subject_type?: string
  from?: string
  to?: string
  sort?: AuditSort
  page?: number
  per_page?: number
}

export interface AuditFilterOptions {
  actions: string[]
  action_groups: string[]
  subject_types: string[]
  actors: {
    id: number
    username: string
    full_name: string | null
    deleted: boolean
  }[]
  has_system: boolean
}

export const listAuditLogs = (filters: AuditFilters, signal?: AbortSignal) =>
  apiPage<AuditEntry>("/admin/audit-logs", { query: { ...filters }, signal })

export const getAuditFilters = (signal?: AbortSignal) =>
  api<AuditFilterOptions>("/admin/audit-logs/filters", { signal })

/** A change field is {old, new}, or a plain value (a reason, a count…). */
export type AuditChange = { old: unknown; new: unknown }

export const isChangePair = (v: unknown): v is AuditChange =>
  typeof v === "object" && v !== null && "old" in v && "new" in v
