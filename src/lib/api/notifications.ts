import * as React from "react"
import { api, apiWithMeta, type PageMeta } from "@/lib/api/client"

/*
 * The signed-in staff member's own notifications (/notifications), their
 * channel choices (/notifications/preferences) and their Telegram link
 * (/telegram/link). Staff alerts (orders and deposits to review, new tickets
 * and warranty claims, low supplier balances) arrive here.
 */

export type NotificationChannel = "database" | "mail" | "telegram"

export interface StaffNotification {
  id: string
  /** Backend NotificationEvent, e.g. "order_needs_review". */
  event: string
  title: string
  body: string
  data: Record<string, unknown>
  read_at: string | null
  created_at: string
}

export type NotificationMeta = PageMeta & { unread: number }

export const listNotifications = (
  query: { unread?: boolean; page?: number; per_page?: number },
  signal?: AbortSignal
) =>
  apiWithMeta<StaffNotification[], NotificationMeta>("/notifications", {
    query: { ...query, unread: query.unread ? 1 : undefined },
    signal,
  })

/** No ids = mark everything read. Returns the new unread count. */
export const markNotificationsRead = (ids?: string[]) =>
  api<{ unread: number }>("/notifications/read", {
    method: "POST",
    body: ids ? { ids } : {},
  })

export interface NotificationPreferences {
  channels: NotificationChannel[]
  telegram_linked: boolean
  /** `staff` = a staff alert; the rest are account events. */
  events: { event: string; label: string; staff: boolean }[]
  /** event => channel => enabled */
  preferences: Record<string, Record<NotificationChannel, boolean>>
}

export const getNotificationPreferences = (signal?: AbortSignal) =>
  api<NotificationPreferences>("/notifications/preferences", { signal })

/** Only the pairs sent change; returns the full matrix. */
export const updateNotificationPreferences = (
  changes: Record<string, Partial<Record<NotificationChannel, boolean>>>
) =>
  api<NotificationPreferences>("/notifications/preferences", {
    method: "PATCH",
    body: { preferences: changes },
  })

export interface TelegramLink {
  /** False until the bot is set up in Settings → Telegram. */
  available: boolean
  linked: boolean
  telegram_username: string | null
  linked_at: string | null
}

export interface TelegramLinkCode {
  code: string
  /** Opens the bot with the code filled in. */
  link: string
  expires_at: string
}

export const getTelegramLink = (signal?: AbortSignal) =>
  api<TelegramLink>("/telegram/link", { signal })

export const createTelegramLinkCode = () =>
  api<TelegramLinkCode>("/telegram/link-code", { method: "POST" })

export const unlinkTelegram = () =>
  api<{ linked: false }>("/telegram/link", { method: "DELETE" })

/* ------------------------------ Presentation ------------------------------ */

export type NotificationTone = "info" | "success" | "warning" | "danger"

const TONES: Record<string, NotificationTone> = {
  supplier_balance_low: "warning",
  order_needs_review: "warning",
  deposit_needs_review: "warning",
  ticket_opened: "info",
  replacement_requested: "info",
  api_access_requested: "info",
  order_failed: "danger",
  order_refunded: "warning",
  order_completed: "success",
  deposit_credited: "success",
}

export const notificationTone = (n: StaffNotification): NotificationTone =>
  TONES[n.event] ?? "info"

const str = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v) : null

/** Where clicking the notification goes, from its event and data. */
export function notificationLink(n: StaffNotification): string | undefined {
  const d = n.data
  switch (n.event) {
    case "order_needs_review":
      return str(d.order)
        ? `/orders/${str(d.order)}`
        : "/orders?status=needs_review"
    case "supplier_balance_low":
      return "/providers"
    case "deposit_needs_review":
      return str(d.deposit_id) ? `/deposits/${str(d.deposit_id)}` : "/deposits"
    case "ticket_opened":
      return str(d.ticket) ? `/support/${str(d.ticket)}` : "/support"
    case "replacement_requested":
      return "/accounts/replacements"
    case "api_access_requested":
      return "/api-access"
    default:
      return undefined
  }
}

/* --------------------------------- Feed ----------------------------------- */

const CHANGED = "goflexa:notifications-changed"

/** Tells the bell (and any open list) to reload, after marking things read. */
export const announceNotificationsChange = () =>
  window.dispatchEvent(new Event(CHANGED))

/**
 * The newest notifications and the unread count for the header bell,
 * refreshed every 30s and whenever this tab marks something read.
 */
export function useNotificationFeed(limit = 5, intervalMs = 30_000) {
  const [items, setItems] = React.useState<StaffNotification[] | null>(null)
  const [unread, setUnread] = React.useState(0)

  React.useEffect(() => {
    let ctrl = new AbortController()
    const load = () => {
      ctrl.abort()
      ctrl = new AbortController()
      listNotifications({ per_page: limit }, ctrl.signal)
        .then((res) => {
          setItems(res.data)
          setUnread(res.meta.unread ?? 0)
        })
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
  }, [limit, intervalMs])

  return { items, unread }
}
