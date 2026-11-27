import { api } from "./client"

/**
 * The sliding banners on the customer dashboard, managed by admins
 * (/admin/banners): a picture with an optional link. Customers only get the
 * ones that have a picture, are switched on and are inside their dates.
 */

export type BannerStatus = "live" | "scheduled" | "expired" | "hidden" | "no_picture"

export interface Banner {
  id: number
  /** The admin's own name for it, also the picture's description. */
  title: string
  /** An https link, or a page in the app such as /sms-service. */
  link_url: string | null
  image_url: string | null
  sort_order: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
  status: BannerStatus
  created_at: string
  updated_at: string
}

export interface BannerInput {
  /** The admin's own name for it, also the picture's description. */
  title: string
  link_url: string | null
  sort_order: number
  is_active: boolean
  starts_at: string | null
  ends_at: string | null
}

/** What the backend accepts (UploadBannerImageRequest, goflexa.uploads.banner_image_max_kb). */
export const BANNER_IMAGE_ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
export const BANNER_IMAGE_MAX_KB = 2048

export const listBanners = (signal?: AbortSignal) =>
  api<Banner[]>("/admin/banners", { signal })

export const createBanner = (input: BannerInput) =>
  api<Banner>("/admin/banners", { method: "POST", body: input })

export const updateBanner = (id: number, input: Partial<BannerInput>) =>
  api<Banner>(`/admin/banners/${id}`, { method: "PATCH", body: input })

export const deleteBanner = (id: number) =>
  api<{ deleted: boolean }>(`/admin/banners/${id}`, { method: "DELETE" })

export function uploadBannerImage(id: number, file: File) {
  const body = new FormData()
  body.append("file", file)
  return api<Banner>(`/admin/banners/${id}/image`, { method: "POST", body })
}

export const removeBannerImage = (id: number) =>
  api<Banner>(`/admin/banners/${id}/image`, { method: "DELETE" })
