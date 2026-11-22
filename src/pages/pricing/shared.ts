import type { FxRate, MarkupType } from "@/lib/api/pricing"
import { usd, usd4 } from "@/lib/format"

export const PRICING_SUBNAV = [
  { to: "/pricing/markups", label: "Tier markups" },
  { to: "/pricing/overrides", label: "Service overrides" },
  { to: "/pricing/fx-rates", label: "FX rates" },
]

export const markupText = (type: MarkupType, value: string | number) =>
  type === "percent" ? `${Number(value)}%` : `+${usd(Number(value))}`

/** A cost in another currency as the backend converts it: × usd_per_unit × (1 + spread). */
export const costToUsd = (amount: number, rate: FxRate) =>
  amount * Number(rate.usd_per_unit) * (1 + Number(rate.spread_pct) / 100)

/** Costs below a cent (boosting rates, small NGN plans) need more places. */
export const costText = (n: number) => (n > 0 && n < 1 ? usd4(n) : usd(n))

/** A decimal the backend accepts: non-negative, at most `places` decimals. */
export const isDecimal = (value: string, places = 4) =>
  new RegExp(`^\\d{1,12}(\\.\\d{1,${places}})?$`).test(value.trim())
