import { api, apiWithMeta } from "./client"

/**
 * Platform settings (/admin/settings, admin-only). The backend registry is
 * the source of truth for keys, types, defaults and validation; the admin
 * app only adds labels and layout (pages/settings/layout.ts).
 */

export type SettingType =
  | "string"
  | "text"
  | "int"
  | "decimal"
  | "bool"
  | "json"
  | "url"
  | "email"
  | "color"
  | "image"
  | "secret"
  | "enum"

export type SettingValue =
  string | number | boolean | null | unknown[] | Record<string, unknown>

/** SettingResource. A secret's value is masked ("••••1a2b") or null when unset; its default is never sent. */
export interface Setting {
  /** "{group}.{name}" */
  key: string
  name: string
  type: SettingType
  value: SettingValue
  default: SettingValue
  is_default: boolean
  is_secret: boolean
  /** Customers can read it through GET /config. */
  is_public: boolean
  nullable: boolean
  options: string[] | null
  description: string
  updated_at: string | null
  updated_by: number | null
  updated_by_name: string | null
}

/** Every group at once, keyed by group name. */
export const listAllSettings = (signal?: AbortSignal) =>
  api<Record<string, Setting[]>>("/admin/settings", { signal })

export const getSettingsGroup = (group: string, signal?: AbortSignal) =>
  api<Setting[]>(`/admin/settings/${group}`, { signal })

/**
 * Saves several settings of one group, keyed by name (not the full key).
 * Decimals go as strings and JSON as objects. Sending a secret's mask or ""
 * keeps it; null clears it. `changed` lists the full keys that really changed.
 */
export async function updateSettingsGroup(
  group: string,
  values: Record<string, SettingValue>
): Promise<{ settings: Setting[]; changed: string[] }> {
  const { data, meta } = await apiWithMeta<Setting[], { changed: string[] }>(
    `/admin/settings/${group}`,
    { method: "PATCH", body: values }
  )
  return { settings: data, changed: meta.changed ?? [] }
}

/** Settings that take an uploaded file: POST /admin/settings/brand/{asset}. */
export type BrandAsset = "logo" | "logo-dark" | "favicon"

export const BRAND_ASSETS: Record<string, BrandAsset> = {
  "brand.logo_url": "logo",
  "brand.logo_dark_url": "logo-dark",
  "brand.favicon_url": "favicon",
}

/** What the backend accepts (UploadBrandAssetRequest, goflexa.uploads.brand_asset_max_kb). */
export const BRAND_ASSET_ACCEPT =
  ".png,.webp,.svg,image/png,image/webp,image/svg+xml"
export const BRAND_ASSET_MAX_KB = 1024

export function uploadBrandAsset(asset: BrandAsset, file: File) {
  const body = new FormData()
  body.append("file", file)
  return api<{ key: string; url: string }>(`/admin/settings/brand/${asset}`, {
    method: "POST",
    body,
  })
}

/** One X event as the check found it. */
export interface XEventCheck {
  event_id: string | null
  status: "ok" | "wrong" | "not_set" | "unknown"
  message: string
}

export interface XConversionsCheck {
  ok: boolean
  enabled: boolean
  message: string
  events: Record<"signup" | "deposit" | "order", XEventCheck>
}

/**
 * Checks the saved X pixel ID, Conversions API token and event IDs against X.
 * Records nothing in X.
 */
export const checkXConversions = () =>
  api<XConversionsCheck>("/admin/tracking/x/check", { method: "POST" })
