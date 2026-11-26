import * as React from "react"
import {
  CheckCircle2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, CardHeader, Switch, type BadgeTone } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { syncListings } from "@/lib/api/accounts"
import { syncPackages, syncPlans } from "@/lib/api/catalog"
import { errorMessage } from "@/lib/api/client"
import { syncFxRates, syncSmmPanel } from "@/lib/api/pricing"
import {
  listAdminProviders,
  syncNumberCatalog,
} from "@/lib/api/providers"
import {
  deleteFailed,
  getQueues,
  retryFailed,
  runQueueNow,
  type FailedJob,
  type PendingJob,
  type QueueOverview,
  type QueueRow,
} from "@/lib/api/queues"
import { dateTime, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const REFRESH_MS = 10_000

const QUEUE_INFO: Record<string, { title: string; text: string }> = {
  default: {
    title: "Default queue",
    text: "Orders, payments, order checks and announcements. Worked every minute.",
  },
  long: {
    title: "Long queue",
    text: "Catalogue syncs that can run for minutes. Worked every minute by its own worker.",
  },
}

const SCHEDULER_TONE: Record<QueueOverview["scheduler"]["status"], BadgeTone> =
  { ok: "success", stale: "danger", never: "warning" }

function waitText(seconds: number | null) {
  if (seconds === null) return "—"
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`
  return `${(seconds / 3600).toFixed(1)} h`
}

/** A catalogue sync the page can start, and how it runs. */
interface SyncTarget {
  key: string
  label: string
  hint: string
  run: () => Promise<string>
}

/**
 * Every background queue at a glance: what is waiting, running and failed,
 * with run-now, retry and delete, and a button for each catalogue sync.
 */
export function QueuesPage() {
  usePageTitle("Queues")
  const toast = useToast()
  const confirm = useConfirm()
  const [data, setData] = React.useState<QueueOverview | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [auto, setAuto] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [busy, setBusy] = React.useState<string | null>(null)

  const load = React.useCallback(
    (signal?: AbortSignal) =>
      getQueues(signal)
        .then((overview) => {
          setData(overview)
          setError(null)
        })
        .catch((err) => !signal?.aborted && setError(errorMessage(err))),
    []
  )

  /** The Refresh button: reload, with the icon spinning meanwhile. */
  const refresh = () => {
    setRefreshing(true)
    void load().finally(() => setRefreshing(false))
  }

  React.useEffect(() => {
    const ctrl = new AbortController()
    void load(ctrl.signal)
    if (!auto) return () => ctrl.abort()
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(ctrl.signal)
    }, REFRESH_MS)
    return () => {
      ctrl.abort()
      window.clearInterval(timer)
    }
  }, [auto, load])

  /** Runs one action with a busy flag, a toast and a reload. */
  const act = async (
    key: string,
    action: () => Promise<string>,
    failTitle: string
  ) => {
    setBusy(key)
    try {
      toast.success(await action())
    } catch (err) {
      toast.error(failTitle, errorMessage(err))
    } finally {
      setBusy(null)
      void load()
    }
  }

  const syncs: SyncTarget[] = [
    {
      key: "numbers",
      label: "Numbers",
      hint: "All servers",
      run: async () => {
        await syncNumberCatalog()
        return "Number catalogues queued"
      },
    },
    {
      key: "accounts",
      label: "Verified Social Media Accounts",
      hint: "All suppliers",
      run: async () => {
        const rows = await syncListings()
        const started = rows.filter((r) => r.status === "queued").length
        return started > 0
          ? `${started} supplier sync${started === 1 ? "" : "s"} queued`
          : "Nothing to start (already running, or no keys)"
      },
    },
    {
      key: "smm",
      label: "Boosting panels",
      hint: "Every panel",
      run: async () => {
        const panels = (await listAdminProviders()).filter(
          (p) => p.vertical === "boosting" && p.smm_panel_id
        )
        await Promise.all(panels.map((p) => syncSmmPanel(p.smm_panel_id!)))
        return `${panels.length} panel sync${panels.length === 1 ? "" : "s"} queued`
      },
    },
    {
      key: "esim",
      label: "eSIM packages",
      hint: "Runs now, can take a minute",
      run: async () => {
        const rows = await syncPackages()
        const failed = rows.filter((r) => r.error).length
        if (failed > 0) throw new Error(`${failed} supplier(s) failed`)
        return "eSIM packages synced"
      },
    },
    {
      key: "data",
      label: "Data plans",
      hint: "Runs now",
      run: async () => {
        const providers = (await listAdminProviders()).filter(
          (p) => p.vertical === "data" && p.supports_plan_sync && p.is_configured
        )
        await Promise.all(providers.map((p) => syncPlans(p.id)))
        return `${providers.length} data supplier${providers.length === 1 ? "" : "s"} synced`
      },
    },
    {
      key: "fx",
      label: "FX rates",
      hint: "Runs now",
      run: async () => {
        await syncFxRates()
        return "FX rates synced"
      },
    },
  ]

  const runNow = () =>
    act(
      "run",
      async () => {
        const r = await runQueueNow()
        return r.ran > 0
          ? `Ran ${r.ran} job${r.ran === 1 ? "" : "s"}${r.waiting > 0 ? `, ${r.waiting} still waiting` : ""}`
          : "Nothing was waiting"
      },
      "Couldn't run the queue"
    )

  const retryOne = (job: FailedJob) =>
    act(
      `retry:${job.uuid}`,
      async () => {
        await retryFailed({ uuid: job.uuid })
        return `${job.job} put back on the ${job.queue} queue`
      },
      "Couldn't retry"
    )

  const retryAll = () =>
    confirm({
      title: `Retry all ${data?.failed_total ?? ""} failed jobs?`,
      description:
        "Every failed job goes back on its queue and runs again within a minute.",
      confirmLabel: "Retry all",
      onConfirm: () =>
        act(
          "retry:all",
          async () => {
            const r = await retryFailed({ all: true })
            return `${r.retried} job${r.retried === 1 ? "" : "s"} put back on their queues`
          },
          "Couldn't retry"
        ),
    })

  const deleteOne = (job: FailedJob) =>
    confirm({
      title: `Delete this failed ${job.job}?`,
      description: "It is removed for good and will not run again.",
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: () =>
        act(
          `delete:${job.uuid}`,
          async () => {
            await deleteFailed({ uuid: job.uuid })
            return "Failed job deleted"
          },
          "Couldn't delete"
        ),
    })

  const deleteAll = () =>
    confirm({
      title: `Delete all ${data?.failed_total ?? ""} failed jobs?`,
      description: "They are removed for good and will not run again.",
      confirmLabel: "Delete all",
      tone: "danger",
      onConfirm: () =>
        act(
          "delete:all",
          async () => {
            const r = await deleteFailed({ all: true })
            return `${r.deleted} failed job${r.deleted === 1 ? "" : "s"} deleted`
          },
          "Couldn't delete"
        ),
    })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Queues"
        description="Background work: orders, payments, order checks and catalogue syncs. Refresh the numbers, run a queue now, retry what failed, or start a sync."
        actions={
          <>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Auto-refresh
              <Switch
                label="Auto-refresh every 10 seconds"
                checked={auto}
                onCheckedChange={setAuto}
              />
            </label>
            <Button
              variant="outline"
              onClick={refresh}
              disabled={refreshing}
            >
              <RefreshCw className={cn(refreshing && "animate-spin")} /> Refresh
            </Button>
          </>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load the queues">
          {error}
        </Notice>
      )}

      {data === null && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : (
        data && (
          <>
            <WorkerStatus data={data} />

            <div className="grid gap-4 lg:grid-cols-2">
              {data.queues.map((q) => (
                <QueueCard
                  key={q.name}
                  queue={q}
                  running={busy === "run"}
                  onRun={runNow}
                />
              ))}
            </div>

            <Card>
              <CardHeader
                title="Catalogue syncs"
                description="Fetch a fresh service list from the suppliers now instead of waiting for the schedule. Numbers, logs and boosting run on the queues; eSIM, data and FX run while you wait."
              />
              <div className="grid gap-3 p-5 pt-2 sm:grid-cols-2 xl:grid-cols-3">
                {syncs.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.hint}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy !== null}
                      onClick={() =>
                        act(`sync:${s.key}`, s.run, `Couldn't sync ${s.label}`)
                      }
                    >
                      {busy === `sync:${s.key}` ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <RefreshCw />
                      )}
                      Sync
                    </Button>
                  </div>
                ))}
              </div>
            </Card>

            <FailedJobs
              data={data}
              busy={busy}
              onRetry={retryOne}
              onDelete={deleteOne}
              onRetryAll={retryAll}
              onDeleteAll={deleteAll}
            />

            <PendingJobs jobs={data.pending} />
          </>
        )
      )}
    </div>
  )
}

function WorkerStatus({ data }: { data: QueueOverview }) {
  const { status, last_run } = data.scheduler
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          Scheduler
          <Badge tone={SCHEDULER_TONE[status]} dot>
            {status === "ok"
              ? "Running"
              : status === "stale"
                ? "Stopped"
                : "Not seen yet"}
          </Badge>
          {last_run && <span>last ran {timeAgo(last_run)}</span>}
        </span>
        <span>
          Driver: {data.driver}
          {data.long_driver !== data.driver ? ` (long: ${data.long_driver})` : ""}
        </span>
        <span>Checked {timeAgo(data.checked_at)}</span>
      </div>
      {status !== "ok" && (
        <Notice tone="warning" title="The scheduler isn't running">
          Nothing is picking jobs up on its own. Check that the cron entry for{" "}
          <code>schedule:run</code> runs every minute. Use “Run now” on the
          default queue meanwhile.
        </Notice>
      )}
    </>
  )
}

function QueueCard({
  queue: q,
  running,
  onRun,
}: {
  queue: QueueRow
  running: boolean
  onRun: () => void
}) {
  const info = QUEUE_INFO[q.name] ?? {
    title: `${q.name} queue`,
    text: "An extra queue.",
  }
  const stats: { label: string; value: string; tone?: string }[] = [
    { label: "Waiting", value: String(q.waiting) },
    { label: "Running", value: String(q.running) },
    { label: "Delayed", value: String(q.delayed) },
    {
      label: "Failed",
      value: String(q.failed),
      tone: q.failed > 0 ? "text-destructive" : undefined,
    },
    { label: "Oldest wait", value: waitText(q.oldest_wait_seconds) },
  ]
  return (
    <Card>
      <CardHeader
        title={info.title}
        description={info.text}
        action={
          q.name === "default" ? (
            <Button size="sm" onClick={onRun} disabled={running}>
              {running ? <Loader2 className="animate-spin" /> : <Play />}
              Run now
            </Button>
          ) : undefined
        }
      />
      <dl className="grid grid-cols-5 gap-2 p-5 pt-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-muted/50 px-3 py-2.5">
            <dt className="text-[11px] text-muted-foreground">{s.label}</dt>
            <dd className={cn("font-heading text-lg font-semibold", s.tone)}>
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function FailedJobs({
  data,
  busy,
  onRetry,
  onDelete,
  onRetryAll,
  onDeleteAll,
}: {
  data: QueueOverview
  busy: string | null
  onRetry: (job: FailedJob) => void
  onDelete: (job: FailedJob) => void
  onRetryAll: () => void
  onDeleteAll: () => void
}) {
  return (
    <Card>
      <CardHeader
        title={`Failed jobs (${data.failed_total})`}
        description={
          data.failed_total > data.failed.length
            ? `The newest ${data.failed.length} are listed. Failed jobs are cleared after 14 days.`
            : "Failed jobs are cleared after 14 days."
        }
        action={
          data.failed_total > 0 && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                onClick={onRetryAll}
              >
                <RotateCcw /> Retry all
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={busy !== null}
                onClick={onDeleteAll}
              >
                <Trash2 /> Delete all
              </Button>
            </div>
          )
        }
      />
      {data.failed.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No failed jobs"
          description="Everything that ran, worked."
        />
      ) : (
        <ul className="divide-y divide-border">
          {data.failed.map((j) => (
            <li
              key={j.uuid}
              className="flex flex-wrap items-start justify-between gap-3 px-5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {j.job}
                  <Badge>{j.queue}</Badge>
                  {j.failed_at && (
                    <span className="text-xs font-normal text-muted-foreground">
                      {dateTime(j.failed_at)}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs wrap-break-word text-muted-foreground">
                  {j.error || "No error message."}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => onRetry(j)}
                >
                  {busy === `retry:${j.uuid}` ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <RotateCcw />
                  )}
                  Retry
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete failed job"
                  disabled={busy !== null}
                  onClick={() => onDelete(j)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const STATE_TONE: Record<PendingJob["state"], BadgeTone> = {
  waiting: "info",
  running: "brand",
  delayed: "warning",
}

function PendingJobs({ jobs }: { jobs: PendingJob[] }) {
  return (
    <Card>
      <CardHeader
        title="Next in line"
        description="The jobs that have waited longest, oldest first (up to 50)."
      />
      {jobs.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Nothing queued"
          description="Every queue is empty."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-2 font-medium">Job</th>
                <th className="px-3 py-2 font-medium">Queue</th>
                <th className="px-3 py-2 font-medium">State</th>
                <th className="px-3 py-2 font-medium">Tries</th>
                <th className="px-5 py-2 font-medium">Queued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-5 py-2.5 font-medium">{j.job}</td>
                  <td className="px-3 py-2.5">{j.queue}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={STATE_TONE[j.state]}>{j.state}</Badge>
                  </td>
                  <td className="px-3 py-2.5">{j.attempts}</td>
                  <td className="px-5 py-2.5 text-muted-foreground">
                    {timeAgo(j.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
