import * as React from "react"
import { api, apiPage, type Page } from "./client"
import type { OrderUserSummary } from "./orders"

/**
 * The support queue (/admin/support/tickets/*), for admins and assistants.
 */

export type TicketStatus =
  "open" | "awaiting_staff" | "awaiting_user" | "closed"

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "New",
  awaiting_staff: "Waiting on us",
  awaiting_user: "Waiting on customer",
  closed: "Closed",
}

export type TicketSort = "queue" | "newest" | "oldest"

export interface TicketAttachment {
  name: string
  mime: string
  size: number
  /** Signed; expires after support.attachment_url_minutes. */
  url: string
}

export interface TicketMessage {
  id: number
  is_staff: boolean
  author: string | null
  body: string
  attachments: TicketAttachment[]
  created_at: string
}

/** TicketResource for staff. */
export interface AdminTicket {
  uuid: string
  subject: string
  category: string
  status: TicketStatus
  order_uuid: string | null
  last_reply_at: string | null
  closed_at: string | null
  created_at: string
  user: OrderUserSummary
  assigned_to: { id: number; username: string; full_name: string } | null
  /** Queue rows only. */
  messages_count?: number
  last_message?: {
    snippet: string
    is_staff: boolean
    author: string | null
    attachments: number
    created_at: string
  } | null
  /** The single-ticket view only. */
  messages?: TicketMessage[]
}

export interface TicketFilters {
  q?: string
  status?: string
  category?: string
  /** A staff id, or "none". */
  assigned_to?: string
  user_id?: number
  sort?: TicketSort
  page?: number
  per_page?: number
}

export interface TicketStats {
  open: number
  awaiting_staff: number
  awaiting_user: number
  closed: number
  needs_reply: number
  unassigned: number
  mine: number
}

const base = "/admin/support/tickets"

export const listTickets = (
  filters: TicketFilters,
  signal?: AbortSignal
): Promise<Page<AdminTicket>> =>
  apiPage<AdminTicket>(base, { query: { ...filters }, signal })

export const getTicketStats = (signal?: AbortSignal) =>
  api<TicketStats>(`${base}/stats`, { signal })

export const getTicket = (uuid: string, signal?: AbortSignal) =>
  api<AdminTicket>(`${base}/${uuid}`, { signal })

/** Sets the ticket to waiting on the customer and notifies them. */
export function replyTicket(uuid: string, body: string, files: File[] = []) {
  const data = new FormData()
  data.append("body", body)
  for (const file of files) data.append("attachments[]", file)
  return api<AdminTicket>(`${base}/${uuid}/messages`, {
    method: "POST",
    body: data,
  })
}

export const assignTicket = (uuid: string, assigneeId: number | null) =>
  api<AdminTicket>(`${base}/${uuid}/assign`, {
    method: "POST",
    body: { assignee_id: assigneeId },
  })

/** The customer is notified. */
export const closeTicket = (uuid: string) =>
  api<AdminTicket>(`${base}/${uuid}/close`, { method: "POST" })

/* --------------------------------- Helpers -------------------------------- */

/** The tail of the uuid, as for orders and deposits. */
export const ticketNumber = (uuid: string) =>
  uuid.replace(/-/g, "").slice(-8).toUpperCase()

export const formatBytes = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** Matches the backend's TicketAttachments::MIMES. */
export const ATTACH_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
export const ATTACH_ALLOWED = /\.(jpe?g|png|webp|pdf)$/i

/* ------------------------- Shared "needs reply" count ---------------------- */

const CHANGED = "goflexa:support-changed"

/** Tell the sidebar badge (and any open list) that the queue changed. */
export const announceSupportChange = () =>
  window.dispatchEvent(new Event(CHANGED))

/**
 * The queue counts, refreshed every minute and whenever this tab changes a
 * ticket. null until the first answer.
 */
export function useTicketStats(intervalMs = 60_000): TicketStats | null {
  const [stats, setStats] = React.useState<TicketStats | null>(null)
  React.useEffect(() => {
    let ctrl = new AbortController()
    const load = () => {
      ctrl.abort()
      ctrl = new AbortController()
      getTicketStats(ctrl.signal)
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
