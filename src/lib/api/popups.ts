import { api } from "./client"

/**
 * The popups over the customer dashboard and the landing page, managed by admins (/admin/popups):
 * a heading, some text, an optional action button (customers always get a
 * Dismiss button too), a schedule, and how often each customer sees it.
 */

export type PopupFrequency =
  "every_visit" | "daily" | "weekly" | "monthly" | "once"

export type PopupPlacement = "dashboard" | "landing" | "both"

export const PLACEMENTS: { value: PopupPlacement; label: string; note: string }[] = [
  { value: "dashboard", label: "Dashboard", note: "Signed-in customers, when they open the dashboard" },
  { value: "landing", label: "Landing page", note: "Signed-out visitors on the public home page" },
  { value: "both", label: "Both", note: "The dashboard and the landing page" },
]

export type PopupStatus = "live" | "scheduled" | "expired" | "hidden"

export const FREQUENCIES: { value: PopupFrequency; label: string; note: string }[] = [
  { value: "every_visit", label: "Every visit", note: "Each time they open the dashboard" },
  { value: "daily", label: "Once a day", note: "Not again until 24 hours later" },
  { value: "weekly", label: "Once a week", note: "Not again until 7 days later" },
  { value: "monthly", label: "Once a month", note: "Not again until a month later" },
  { value: "once", label: "Only once", note: "Each customer sees it one time, ever" },
]

export interface Popup {
  id: number
  title: string
  body: string | null
  button_text: string | null
  /** A page in the app such as /sms-service, or an https link. */
  button_url: string | null
  frequency: PopupFrequency
  frequency_label: string
  placement: PopupPlacement
  placement_label: string
  sort_order: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
  status: PopupStatus
  /** How many customers have seen it at least once. */
  viewers: number
  created_at: string
  updated_at: string
}

export interface PopupInput {
  title: string
  body: string | null
  button_text: string | null
  button_url: string | null
  frequency: PopupFrequency
  placement: PopupPlacement
  sort_order: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
}

export const listPopups = (signal?: AbortSignal) =>
  api<Popup[]>("/admin/popups", { signal })

export const createPopup = (input: PopupInput) =>
  api<Popup>("/admin/popups", { method: "POST", body: input })

export const updatePopup = (id: number, input: Partial<PopupInput>) =>
  api<Popup>(`/admin/popups/${id}`, { method: "PATCH", body: input })

export const deletePopup = (id: number) =>
  api<{ deleted: boolean }>(`/admin/popups/${id}`, { method: "DELETE" })
