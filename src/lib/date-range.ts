/* The date ranges reports offer. Plain calendar arithmetic on "YYYY-MM-DD";
   no time zone involved. */

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export const RANGE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
] as const

/** The days a preset covers, counted from today; null for anything else. */
export function presetRange(
  preset: string,
  today: string
): [string, string] | null {
  const firstOfMonth = `${today.slice(0, 8)}01`
  switch (preset) {
    case "today":
      return [today, today]
    case "yesterday":
      return [addDays(today, -1), addDays(today, -1)]
    case "7d":
      return [addDays(today, -6), today]
    case "30d":
      return [addDays(today, -29), today]
    case "month":
      return [firstOfMonth, today]
    case "last_month": {
      const end = addDays(firstOfMonth, -1)
      return [`${end.slice(0, 8)}01`, end]
    }
    default:
      return null
  }
}
