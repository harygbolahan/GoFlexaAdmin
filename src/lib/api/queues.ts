import { api } from "./client"

/**
 * The background queues (/admin/queues, admin-only): what is waiting, running
 * and failed, plus run-now, retry and delete. A worker starts every minute
 * from the cron entry; "run now" works the default queue in the request.
 */

export interface QueueRow {
  /** "default" (orders, payments, checks) or "long" (catalog syncs); others appear if used. */
  name: string
  /** Ready to run now. */
  waiting: number
  /** Scheduled for later (retries backing off). */
  delayed: number
  running: number
  /** How long the longest-waiting ready job has waited; null when none. */
  oldest_wait_seconds: number | null
  failed: number
}

export interface PendingJob {
  id: number
  queue: string
  job: string
  attempts: number
  state: "waiting" | "running" | "delayed"
  created_at: string
}

export interface FailedJob {
  uuid: string
  queue: string
  job: string
  /** First line of the error. */
  error: string
  failed_at: string | null
}

export interface QueueOverview {
  driver: string
  long_driver: string
  scheduler: { status: "ok" | "stale" | "never"; last_run: string | null }
  queues: QueueRow[]
  /** The oldest 50 jobs. */
  pending: PendingJob[]
  /** The newest 50 failures. */
  failed: FailedJob[]
  failed_total: number
  checked_at: string
}

export const getQueues = (signal?: AbortSignal) =>
  api<QueueOverview>("/admin/queues", { signal })

/** Works the default queue for up to 20 seconds. */
export const runQueueNow = () =>
  api<{ ran: number; waiting: number }>("/admin/queues/run", {
    method: "POST",
  })

/** One failed job (by uuid), or all of them. */
export const retryFailed = (target: { uuid: string } | { all: true }) =>
  api<{ retried: number }>("/admin/queues/failed/retry", {
    method: "POST",
    body: target,
  })

export const deleteFailed = (target: { uuid: string } | { all: true }) =>
  api<{ deleted: number }>("/admin/queues/failed/delete", {
    method: "POST",
    body: target,
  })
