import { api } from "./client"

/**
 * The customer Tutorials page, managed by admins (/admin/tutorials). Videos
 * on YouTube or Vimeo play inline (`embed_url`); any other https link opens
 * in a new tab. With no thumbnail set, YouTube's own is used.
 */

export interface Tutorial {
  id: number
  title: string
  description: string | null
  video_url: string
  embed_url: string | null
  /** The thumbnail shown (custom, or YouTube's). */
  thumbnail_url: string | null
  /** The one an admin set, if any. */
  custom_thumbnail_url: string | null
  category: string | null
  icon: string | null
  color: string | null
  highlight: boolean
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface TutorialInput {
  title: string
  description: string | null
  video_url: string
  thumbnail_url: string | null
  category: string | null
  icon: string | null
  color: string | null
  highlight: boolean
  sort_order: number
  is_active: boolean
}

export const listTutorials = (signal?: AbortSignal) =>
  api<Tutorial[]>("/admin/tutorials", { signal })

export const createTutorial = (input: TutorialInput) =>
  api<Tutorial>("/admin/tutorials", { method: "POST", body: input })

export const updateTutorial = (id: number, input: Partial<TutorialInput>) =>
  api<Tutorial>(`/admin/tutorials/${id}`, { method: "PATCH", body: input })

export const deleteTutorial = (id: number) =>
  api<{ deleted: boolean }>(`/admin/tutorials/${id}`, { method: "DELETE" })
