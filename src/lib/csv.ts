import type { Page } from "./api/client"

/** Rows fetched per request when exporting a whole list. */
export const EXPORT_PAGE = 100
/** Exports stop here; narrow the filters for more. */
export const EXPORT_CAP = 5000

/**
 * Every page of a server list (up to EXPORT_CAP rows). `truncated` is true
 * when more rows matched than were fetched.
 */
export async function fetchAllPages<T>(
  load: (page: number, perPage: number) => Promise<Page<T>>
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = []
  let page = 1
  let last: number
  do {
    const res = await load(page, EXPORT_PAGE)
    rows.push(...res.data)
    last = res.meta.last_page
    page += 1
  } while (page <= last && rows.length < EXPORT_CAP)
  return {
    rows: rows.slice(0, EXPORT_CAP),
    truncated: rows.length > EXPORT_CAP || page <= last,
  }
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Saves a CSV file in the browser. */
export function downloadCsv(
  filename: string,
  header: string[],
  lines: unknown[][]
) {
  const body = [header, ...lines].map((l) => l.map(cell).join(",")).join("\n")
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv" }))
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
