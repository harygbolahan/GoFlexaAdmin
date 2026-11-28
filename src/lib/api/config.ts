import * as React from "react"
import { api } from "./client"

/**
 * GET /config: the public, admin-set settings. Only the keys this panel
 * reads are typed.
 */
export interface PublicConfig {
  /** Where the business counts its days; absent on an older server (UTC). */
  business?: { timezone?: string }
  auth?: {
    phone_requirement?: "required" | "optional" | "hidden"
    allow_username_change?: boolean
  }
  telegram?: {
    bot_username?: string | null
  }
  support?: {
    categories?: { key: string; label: string }[]
    max_attachments?: number
    max_attachment_mb?: number
  }
  /** Spend levels, lowest first (amounts are USD decimal strings). */
  levels?: { list?: ConfiguredLevel[] }
  [group: string]: unknown
}

/** One spend level as configured in Settings → Levels. */
export interface ConfiguredLevel {
  key: string
  name: string
  min_spend: string
  discount_pct: string
  benefits: string[]
}

let pending: Promise<PublicConfig> | null = null

/** Forget the cached config, so the next read sees settings that just changed. */
export function resetPublicConfig() {
  pending = null
}

/** Fetched once per page load; a failed fetch is retried on the next call. */
export function loadPublicConfig(): Promise<PublicConfig> {
  pending ??= api<PublicConfig>("/config", { token: false }).catch((err) => {
    pending = null
    throw err
  })
  return pending
}

/**
 * The configured levels, lowest first. Empty until the config loads, so
 * callers show the raw key rather than nothing.
 */
export function useLevels(): ConfiguredLevel[] {
  return usePublicConfig()?.levels?.list ?? []
}

/** The admin-set name of a level key; unknown keys (older orders) show as written. */
export function levelName(levels: ConfiguredLevel[], key: string): string {
  return (
    levels.find((l) => l.key === key)?.name ??
    key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
  )
}

/** null until loaded (or if the server can't be reached). */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = React.useState<PublicConfig | null>(null)
  React.useEffect(() => {
    let live = true
    loadPublicConfig()
      .then((c) => live && setConfig(c))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  return config
}
