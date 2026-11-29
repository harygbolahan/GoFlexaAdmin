import { api, apiPage, type Page } from "@/lib/api/client"

/*
 * BitraHQ user import (admins only): the export is uploaded in chunks,
 * previewed in the background (a dry run), then imported in the background.
 * Plus the read-only "Earlier history" brought over for each user.
 */

export type ImportStatus =
  | "uploading"
  | "uploaded"
  | "analyzing"
  | "ready"
  | "importing"
  | "imported"
  | "failed"

export type ImportResult =
  | "imported"
  | "merged"
  | "already_imported"
  | "skipped_existing_email"
  | "skipped_duplicate_email"
  | "skipped_invalid_email"
  | "skipped_bad_password"
  | "error"

export interface ImportTotals {
  rows_read: number
  results: Partial<Record<ImportResult, number>>
  balances: {
    users_with_balance: number
    ngn_carried: string
    usd_credited: string
    not_carried_count: number
    not_carried_ngn: string
    negative_zeroed: number
  }
  accounts: {
    linked: number
    taken: number
    pocketfi: number
    paymentpoint: number
  }
  history: { funding: number; number: number; boosting: number; data?: number }
  history_inserted: number
  /** The old site's sales, loaded into the profit analysis by the import. */
  report?: {
    orders: number
    sales_ngn: string
    cost_ngn: string
    profit_ngn: string
    funding_ngn: string
    first_day: string | null
    last_day: string | null
    ngn_per_usd: string
  }
  referrals: {
    linked: number
    already_rewarded: number
    referrer_missing: number
  }
  usernames_changed: number
  profile: {
    suspended: number
    staff_rights_dropped: number
    api_access_dropped: number
    two_factor_dropped: number
    no_phone: number
  }
  top_balances: {
    legacy_id: string
    username: string
    ngn: string
    usd: string
  }[]
}

export interface ImportRun {
  id: number
  status: ImportStatus
  stalled: boolean
  file_name: string | null
  file_size: number
  has_file: boolean
  chunks_total: number
  chunks_received: number
  ngn_per_usd: string | null
  min_balance_ngn: string
  imported: boolean
  progress: {
    stage?: string
    done?: number
    total?: number
    updated_at?: string
  } | null
  totals: ImportTotals | null
  error: string | null
  created_by?: { id: number; username: string } | null
  started_at: string
  previewed_at: string | null
  finished_at: string | null
}

export interface ImportRow {
  legacy_id: string
  user_id: number | null
  result: ImportResult
  result_label: string
  old_username: string | null
  username: string | null
  email: string | null
  balance_ngn: string
  balance_usd: string | null
  accounts: number
  funding_count: number
  number_count: number
  boosting_count: number
  data_count?: number
  note: string | null
}

export interface ImportConfig {
  chunk_bytes: number
  max_file_bytes: number
  extensions: string[]
  suggested_ngn_per_usd: string | null
  suggested_min_balance_ngn: string
}

export type ImportRowGroup = "all" | "imported" | "existing" | "skipped"

export const getImportConfig = (signal?: AbortSignal) =>
  api<ImportConfig>("/admin/imports/config", { signal })

export const listImports = (signal?: AbortSignal) =>
  api<ImportRun[]>("/admin/imports", { signal })

export const getImport = (id: number, signal?: AbortSignal) =>
  api<ImportRun>(`/admin/imports/${id}`, { signal })

export const previewImport = (
  id: number,
  ngnPerUsd: string,
  minBalanceNgn: string
) =>
  api<ImportRun>(`/admin/imports/${id}/preview`, {
    method: "POST",
    body: { ngn_per_usd: ngnPerUsd, min_balance_ngn: minBalanceNgn },
  })

export const startImport = (id: number) =>
  api<ImportRun>(`/admin/imports/${id}/import`, { method: "POST" })

export const deleteImport = (id: number) =>
  api<{ deleted: boolean }>(`/admin/imports/${id}`, { method: "DELETE" })

export const listImportRows = (
  id: number,
  query: {
    group?: ImportRowGroup
    q?: string
    page?: number
    per_page?: number
  },
  signal?: AbortSignal
): Promise<Page<ImportRow>> =>
  apiPage<ImportRow>(`/admin/imports/${id}/rows`, {
    query: {
      group: query.group === "all" ? undefined : query.group,
      q: query.q || undefined,
      page: query.page,
      per_page: query.per_page,
    },
    signal,
  })

/**
 * Uploads `file` in chunks of the server's size, reporting progress (0–1).
 * Resolves with the run once the server has joined the chunks.
 */
export async function uploadExport(
  file: File,
  chunkBytes: number,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal
): Promise<ImportRun> {
  const chunks = Math.max(1, Math.ceil(file.size / chunkBytes))
  let run = await api<ImportRun>("/admin/imports", {
    method: "POST",
    body: { file_name: file.name, file_size: file.size, chunks },
    signal,
  })

  for (let index = 0; index < chunks; index++) {
    const form = new FormData()
    form.append("index", String(index))
    form.append(
      "chunk",
      file.slice(
        index * chunkBytes,
        Math.min(file.size, (index + 1) * chunkBytes)
      ),
      `part-${index}`
    )
    run = await sendChunk(run.id, form, signal)
    onProgress((index + 1) / chunks)
  }

  return run
}

/** One chunk, retried a few times on a network hiccup. */
async function sendChunk(
  id: number,
  form: FormData,
  signal?: AbortSignal
): Promise<ImportRun> {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await api<ImportRun>(`/admin/imports/${id}/chunks`, {
        method: "POST",
        body: form,
        signal,
      })
    } catch (err) {
      lastError = err
      if (signal?.aborted) throw err
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
    }
  }
  throw lastError
}

/* ----------------------------- Earlier history ------------------------------ */

export type LegacyKind = "funding" | "number" | "boosting" | "data"

export interface LegacyHistoryRow {
  id: number
  kind: LegacyKind
  title: string
  amount: { amount: string; currency: string }
  status: string
  details: {
    from?: string
    raw?: string
    phone_number?: string
    sms_code?: string
    service?: string
    country?: string
    type?: string
    category?: string
    link?: string
    quantity?: number
    start_count?: number
    remains?: number
    network?: string
    plan?: string
  }
  occurred_at: string | null
}

export const userEarlierSummary = (userId: number, signal?: AbortSignal) =>
  api<Record<LegacyKind, number>>(
    `/admin/users/${userId}/earlier-history/summary`,
    { signal }
  )

export const userEarlierHistory = (
  userId: number,
  query: { kind: LegacyKind; q?: string; page?: number; per_page?: number },
  signal?: AbortSignal
) =>
  apiPage<LegacyHistoryRow>(`/admin/users/${userId}/earlier-history`, {
    query: { ...query, q: query.q || undefined },
    signal,
  })
