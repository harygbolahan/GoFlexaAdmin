import * as React from "react"
import { api } from "./client"

/**
 * GET /config: the public, admin-set settings. Only the keys this panel
 * reads are typed.
 */
export interface PublicConfig {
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
  [group: string]: unknown
}

let pending: Promise<PublicConfig> | null = null

/** Fetched once per page load; a failed fetch is retried on the next call. */
export function loadPublicConfig(): Promise<PublicConfig> {
  pending ??= api<PublicConfig>("/config", { token: false }).catch((err) => {
    pending = null
    throw err
  })
  return pending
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
