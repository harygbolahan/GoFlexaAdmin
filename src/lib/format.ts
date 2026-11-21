const usdFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})
const usdWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})
const numFmt = new Intl.NumberFormat("en-US")

export const usd = (n: number) => usdFmt.format(n)
export const usdRound = (n: number) => usdWhole.format(n)
export const num = (n: number) => numFmt.format(n)

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" })

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
