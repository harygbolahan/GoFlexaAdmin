/* Shared types and helpers for the mock data. Shapes mirror GoFlexaBackend's admin API resources. */

/** Fixed "now" so every relative date in the mock data is stable between renders. */
export const NOW = new Date("2026-11-21T12:00:00Z")

export const ago = (minutes: number): string =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString()
export const daysAgo = (days: number, extraMinutes = 0): string =>
  ago(days * 1440 + extraMinutes)

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/* ------------------------------- Verticals -------------------------------- */

export type Vertical = "numbers" | "boosting" | "data" | "esim" | "logs"

export const VERTICALS: { key: Vertical; label: string }[] = [
  { key: "numbers", label: "Foreign numbers" },
  { key: "esim", label: "eSIM" },
  { key: "boosting", label: "Boosting" },
  { key: "data", label: "Data" },
  { key: "logs", label: "Logs & accounts" },
]

export const verticalLabel = (key: Vertical): string =>
  VERTICALS.find((v) => v.key === key)?.label ?? key

/* --------------------------------- Tiers ---------------------------------- */

export type UserTier = "end_user" | "reseller" | "api_user"

export const TIERS: { key: UserTier; label: string }[] = [
  { key: "end_user", label: "End user" },
  { key: "reseller", label: "Reseller" },
  { key: "api_user", label: "API user" },
]

export const tierLabel = (key: UserTier): string =>
  TIERS.find((t) => t.key === key)?.label ?? key

/* ------------------------------- Id helpers ------------------------------- */

const hex = (n: number, width: number) =>
  n.toString(16).padStart(width, "0").slice(-width)

/** Deterministic, UUID-shaped id for mock records. */
export const fakeUuid = (kind: number, n: number): string =>
  `${hex(0x1a2b3c00 + n * 7919 + kind * 131, 8)}-${hex(n * 37 + kind, 4)}-7c1d-8e2f-${hex(kind * 1000 + n, 12)}`

/** Short reference shown in tables, e.g. "1A2B5C4F". */
export const shortId = (uuid: string): string => uuid.slice(0, 8).toUpperCase()

export const round2 = (n: number): number => Math.round(n * 100) / 100
export const round4 = (n: number): number => Math.round(n * 10000) / 10000

/** "title_case" -> "Title case" for enum values shown to admins. */
export const humanize = (value: string): string => {
  const s = value.replace(/[_.]/g, " ")
  return s.charAt(0).toUpperCase() + s.slice(1)
}
