import * as React from "react"
import { api } from "./client"

/**
 * GET /admin/display-currency (admins only): the currency the panel shows
 * beside USD amounts (NGN unless Settings → Pricing says otherwise) and the
 * market rate to convert with. One rate converts every USD figure, so the
 * panel does it here. The result is an approximation at today's market rate
 * (no spread), not a recorded amount.
 */
export interface DisplayCurrency {
  currency: string
  /** Units of the currency per 1 USD; null when it has no rate or is USD. */
  units_per_usd: string | null
  updated_at: string | null
}

/** A rate this old is read again the next time a page asks for it. */
const STALE_MS = 5 * 60 * 1000

let current: DisplayCurrency | null = null
let loadedAt = 0
let loading = false
const listeners = new Set<() => void>()

function load() {
  if (loading || Date.now() - loadedAt < STALE_MS) return
  loading = true
  api<DisplayCurrency>("/admin/display-currency")
    .then((value) => {
      current = value
      loadedAt = Date.now()
      listeners.forEach((notify) => notify())
    })
    .catch(() => {
      // Not an admin, or the server is unreachable: show USD only.
      loadedAt = Date.now() - STALE_MS + 30_000
    })
    .finally(() => {
      loading = false
    })
}

/** Forget the rate, so the next read fetches it (after sign-out or a settings change). */
export function resetDisplayCurrency() {
  current = null
  loadedAt = 0
  listeners.forEach((notify) => notify())
}

/** The display currency and its rate; null until loaded or when there is none. */
export function useDisplayCurrency(): DisplayCurrency | null {
  const value = React.useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => current
  )
  React.useEffect(load, [])
  return value
}

/** "₦16,000": a USD amount in the display currency, or null with no rate. */
export function approxLocal(
  usd: number,
  display: DisplayCurrency | null
): string | null {
  const rate = display?.units_per_usd ? Number(display.units_per_usd) : 0
  if (!display || !(rate > 0) || !Number.isFinite(usd)) return null
  const value = usd * rate
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: display.currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: Math.abs(value) >= 100 ? 0 : 2,
    }).format(value)
  } catch {
    return `${display.currency} ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
  }
}
