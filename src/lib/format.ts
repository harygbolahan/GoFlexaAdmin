const usdFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})
const usd4Fmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})
const usdWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})
const numFmt = new Intl.NumberFormat("en-US")

export const usd = (n: number) => usdFmt.format(n)
/** USD with up to 4 decimals, for unit prices and costs. */
export const usd4 = (n: number) => usd4Fmt.format(n)
export const usdRound = (n: number) => usdWhole.format(n)
export const num = (n: number) => numFmt.format(n)

/** Amount in another currency, e.g. money(412500, "NGN") -> "NGN 412,500.00". */
export const money = (n: number, currency: string) =>
  currency === "USD"
    ? usd(n)
    : `${currency} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })

export const fullDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

export const fullDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  })

const relativeFmt = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" })
const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 30],
  ["month", 12],
  ["year", Infinity],
]

/** "3 hours ago", "yesterday", "just now". */
export const timeAgo = (iso: string, now = Date.now()) => {
  let value = (new Date(iso).getTime() - now) / 1000
  if (Math.abs(value) < 45) return "just now"
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(value) < size)
      return relativeFmt.format(Math.round(value), unit)
    value /= size
  }
  return fullDate(iso)
}

export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

/** Megabytes as "512 MB" / "5 GB". */
export const dataSize = (mb: number) =>
  mb >= 1024 ? `${Math.round((mb / 1024) * 10) / 10} GB` : `${mb} MB`

export const fileSize = (bytes: number) =>
  bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.round(bytes / 1000)} KB`
