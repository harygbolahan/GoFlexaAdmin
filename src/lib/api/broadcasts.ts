import { api, apiPage } from "./client"

/**
 * Announcements to customers (admins only): /admin/broadcasts. Each person
 * gets it on the channels the broadcast allows AND they keep on for "News
 * and announcements". Sending goes in batches, one a minute.
 */

export type BroadcastChannel = "mail" | "database" | "telegram"

export const CHANNELS: {
  key: BroadcastChannel
  label: string
  note: string
}[] = [
  { key: "mail", label: "Email", note: "To their sign-in address" },
  { key: "database", label: "In-app", note: "The bell in their account" },
  {
    key: "telegram",
    label: "Telegram",
    note: "Only people who linked Telegram",
  },
]

export interface Audience {
  /** A level key from Settings → Levels. */
  level?: string
  balance_below?: string
  balance_above?: string
  active_within_days?: number
  email_verified?: boolean
}

export interface BroadcastDraft {
  subject: string
  body: string
  action_text?: string | null
  action_url?: string | null
  channels: BroadcastChannel[]
  /** Also pops up on their dashboard until they close it. */
  popup?: boolean
  audience: Audience
}

export interface Broadcast {
  id: number
  subject: string
  body: string
  action_text: string | null
  action_url: string | null
  channels: BroadcastChannel[]
  popup: boolean
  audience: Audience
  status: "sending" | "sent" | "cancelled"
  recipients_count: number
  sent_count: number
  created_by_name: string | null
  finished_at: string | null
  cancelled_at: string | null
  created_at: string
}

export const listBroadcasts = (page = 1, signal?: AbortSignal) =>
  apiPage<Broadcast>("/admin/broadcasts", { query: { page }, signal })

export const previewAudience = (audience: Audience, signal?: AbortSignal) =>
  api<{ count: number; sample: string[] }>("/admin/broadcasts/preview", {
    method: "POST",
    body: { audience },
    signal,
  })

export const sendTestBroadcast = (draft: BroadcastDraft) =>
  api<{ sent: boolean }>("/admin/broadcasts/test", {
    method: "POST",
    body: draft,
  })

export const sendBroadcast = (draft: BroadcastDraft, expected: number) =>
  api<Broadcast>("/admin/broadcasts", {
    method: "POST",
    body: { ...draft, expected_recipients: expected },
  })

export const cancelBroadcast = (id: number) =>
  api<Broadcast>(`/admin/broadcasts/${id}/cancel`, { method: "POST" })
