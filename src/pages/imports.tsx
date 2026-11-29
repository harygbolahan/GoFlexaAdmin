import * as React from "react"
import {
  CheckCircle2,
  FileUp,
  History,
  Landmark,
  Loader2,
  RotateCcw,
  Trash2,
  UserX,
  Users,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import {
  Badge,
  Field,
  Input,
  Segmented,
  type BadgeTone,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import {
  DetailList,
  Notice,
  PageHeader,
  SectionCard,
} from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { useToast } from "@/components/ui/toast"
import { errorMessage, fieldErrors, type PageMeta } from "@/lib/api/client"
import {
  deleteImport,
  getImport,
  getImportConfig,
  listImportRows,
  listImports,
  previewImport,
  startImport,
  uploadExport,
  type ImportConfig,
  type ImportResult,
  type ImportRow,
  type ImportRowGroup,
  type ImportRun,
} from "@/lib/api/imports"
import { calendarDay, dateTime, fileSize, money, num, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"

/*
 * Admin → User import. Upload the old site's database export, preview what
 * will happen to every customer (a dry run on the server), then import.
 */

const POLL_MS = 2000

const naira = (amount: string | number) => money(Number(amount), "NGN")

const RESULT_TONE: Record<ImportResult, BadgeTone> = {
  imported: "success",
  merged: "success",
  already_imported: "info",
  skipped_existing_email: "warning",
  skipped_duplicate_email: "warning",
  skipped_invalid_email: "warning",
  skipped_bad_password: "warning",
  error: "danger",
}

const STAGE_LABEL: Record<string, string> = {
  queued: "Waiting for the background worker",
  reading: "Reading the file",
  users: "Checking customers",
  history: "Copying earlier history and old sales",
}

export function ImportsPage() {
  usePageTitle("User import")
  const toast = useToast()
  const confirm = useConfirm()
  const [config, setConfig] = React.useState<ImportConfig | null>(null)
  const [runs, setRuns] = React.useState<ImportRun[] | null>(null)
  const [run, setRun] = React.useState<ImportRun | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    Promise.all([getImportConfig(ctrl.signal), listImports(ctrl.signal)])
      .then(([cfg, list]) => {
        setConfig(cfg)
        setRuns(list)
        setRun(list.find((r) => r.status !== "imported" || r.has_file) ?? null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [])

  // Follow a running preview or import until it settles.
  const running = run?.status === "analyzing" || run?.status === "importing"
  React.useEffect(() => {
    if (!run || !running) return
    const timer = window.setInterval(() => {
      getImport(run.id)
        .then((fresh) => {
          setRun(fresh)
          if (fresh.status === "ready")
            toast.success("Preview ready", "Check it below, then import.")
          if (fresh.status === "imported") toast.success("Import finished")
          if (fresh.status === "failed")
            toast.error("The import stopped", fresh.error ?? undefined)
        })
        .catch(() => undefined)
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [run, running, toast])

  const replace = (next: ImportRun | null) => {
    setRun(next)
    if (next)
      setRuns((list) => [next, ...(list ?? []).filter((r) => r.id !== next.id)])
  }

  const discard = async () => {
    if (!run) return
    const ok = await confirm({
      title: run.imported ? "Delete the uploaded file?" : "Remove this upload?",
      description: run.imported
        ? "The imported customers stay. Only the file is deleted from the server."
        : "The file and its preview are deleted. Nothing has been imported from it.",
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        await deleteImport(run.id)
      },
    })
    if (!ok) return
    setRuns((list) =>
      (list ?? []).filter((r) => run.imported || r.id !== run.id)
    )
    setRun(null)
    toast.success("Deleted")
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="User import"
        description="Bring customers over from the old site: upload its database export, check the preview, then import. Their old passwords keep working, and the old sales join the profit analysis."
      />

      {error && (
        <Notice tone="danger" title="Couldn't load the import page">
          {error}
        </Notice>
      )}

      {config && runs && (
        <>
          {!run ? (
            <UploadCard config={config} onUploaded={replace} />
          ) : (
            <>
              <FileCard run={run} onDiscard={discard} />
              {run.status !== "imported" && run.status !== "importing" && (
                <PreviewSettings
                  run={run}
                  config={config}
                  onStarted={replace}
                />
              )}
              {running && <ProgressCard run={run} />}
              {run.status === "failed" && (
                <Notice tone="danger" title="The last step stopped">
                  {run.error ?? "The background worker stopped."} Fix the cause
                  and run it again; nothing is created twice.
                </Notice>
              )}
              {run.stalled && (
                <Notice tone="warning" title="No progress for a while">
                  The background worker seems to have stopped. You can start
                  this step again.
                </Notice>
              )}
              {run.totals && !running && (
                <Summary run={run} onImported={replace} />
              )}
              {run.totals && !running && <RowsTable run={run} />}
            </>
          )}
          <PastImports runs={runs} current={run} onOpen={setRun} />
        </>
      )}
    </div>
  )
}

/* --------------------------------- Upload ----------------------------------- */

function UploadCard({
  config,
  onUploaded,
}: {
  config: ImportConfig
  onUploaded: (run: ImportRun) => void
}) {
  const toast = useToast()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [progress, setProgress] = React.useState<number | null>(null)
  const [dragging, setDragging] = React.useState(false)

  const upload = async (file: File) => {
    const ext = file.name.toLowerCase().split(".").pop() ?? ""
    if (!config.extensions.includes(ext)) {
      toast.error(
        "Wrong file type",
        "Upload the .sql export, or the .sql.gz / .zip phpMyAdmin makes."
      )
      return
    }
    if (file.size > config.max_file_bytes) {
      toast.error("That file is too big")
      return
    }
    setProgress(0)
    try {
      const run = await uploadExport(file, config.chunk_bytes, setProgress)
      onUploaded(run)
      toast.success("Uploaded", "Set the rate and preview the import.")
    } catch (err) {
      toast.error("Upload failed", errorMessage(err))
    } finally {
      setProgress(null)
    }
  }

  return (
    <SectionCard
      title="1. Upload the export"
      description="In phpMyAdmin, export the old site's whole database (SQL format; gzip or zip compression is fine and much faster to upload)."
    >
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const file = e.dataTransfer.files[0]
          if (file && progress === null) void upload(file)
        }}
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-border"}`}
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          {progress === null ? (
            <FileUp className="size-5" />
          ) : (
            <Loader2 className="size-5 animate-spin" />
          )}
        </span>
        {progress === null ? (
          <>
            <p className="text-sm font-medium">
              Drop the .sql, .sql.gz or .zip file here
            </p>
            <Button variant="outline" onClick={() => inputRef.current?.click()}>
              Choose file
            </Button>
          </>
        ) : (
          <div className="w-full max-w-sm space-y-2">
            <p className="text-sm font-medium">
              Uploading… {Math.round(progress * 100)}%
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Keep this page open until it finishes.
            </p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept=".sql,.gz,.zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (file) void upload(file)
          }}
        />
      </div>
    </SectionCard>
  )
}

function FileCard({
  run,
  onDiscard,
}: {
  run: ImportRun
  onDiscard: () => void
}) {
  const status: Record<ImportRun["status"], [string, BadgeTone]> = {
    uploading: ["Uploading", "info"],
    uploaded: ["Uploaded", "neutral"],
    analyzing: ["Previewing", "info"],
    ready: ["Preview ready", "brand"],
    importing: ["Importing", "info"],
    imported: ["Imported", "success"],
    failed: ["Stopped", "danger"],
  }
  const [label, tone] = status[run.status]

  return (
    <SectionCard
      title={
        <span className="flex items-center gap-2">
          {run.file_name ?? "Export"} <Badge tone={tone}>{label}</Badge>
        </span>
      }
      description={`${fileSize(run.file_size)} · uploaded ${dateTime(run.started_at)}${run.created_by ? ` by ${run.created_by.username}` : ""}${run.has_file ? "" : " · file deleted from the server"}`}
      action={
        (run.has_file || !run.imported) &&
        !(run.status === "analyzing" || run.status === "importing") ? (
          <Button variant="ghost" size="sm" onClick={onDiscard}>
            <Trash2 /> {run.imported ? "Delete file" : "Remove"}
          </Button>
        ) : undefined
      }
    />
  )
}

/* -------------------------------- Preview ----------------------------------- */

function PreviewSettings({
  run,
  config,
  onStarted,
}: {
  run: ImportRun
  config: ImportConfig
  onStarted: (run: ImportRun) => void
}) {
  const toast = useToast()
  const [rate, setRate] = React.useState(
    run.ngn_per_usd ?? config.suggested_ngn_per_usd ?? ""
  )
  const [minimum, setMinimum] = React.useState(
    run.totals
      ? Number(run.min_balance_ngn).toString()
      : config.suggested_min_balance_ngn
  )
  const [errors, setErrors] = React.useState<
    Partial<Record<"ngn_per_usd" | "min_balance_ngn", string>>
  >({})
  const [busy, setBusy] = React.useState(false)
  const busyRun = run.status === "analyzing"

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      onStarted(await previewImport(run.id, rate.trim(), minimum.trim()))
    } catch (err) {
      const fields = fieldErrors(err, {
        ngn_per_usd: "ngn_per_usd",
        min_balance_ngn: "min_balance_ngn",
      } as const)
      if (fields) setErrors(fields)
      else toast.error("Couldn't start the preview", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SectionCard
      title="2. Preview"
      description="Balances on the old site are in naira; here they become dollars at this rate. Nothing is created until you press Import."
    >
      <form
        onSubmit={submit}
        className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <Field
          label="Naira rate (₦ per $1)"
          hint={
            config.suggested_ngn_per_usd
              ? `Suggested: ₦${config.suggested_ngn_per_usd}`
              : "e.g. 1550"
          }
          error={errors.ngn_per_usd}
        >
          <Input
            inputMode="decimal"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            required
          />
        </Field>
        <Field
          label="Smallest balance carried over (₦)"
          hint="Smaller balances (like ₦5 sign-up bonuses) are dropped."
          error={errors.min_balance_ngn}
        >
          <Input
            inputMode="decimal"
            value={minimum}
            onChange={(e) => setMinimum(e.target.value)}
            required
          />
        </Field>
        <Button
          type="submit"
          disabled={busy || busyRun || run.status === "uploading"}
          className="h-10"
        >
          {busy || busyRun ? (
            <Loader2 className="animate-spin" />
          ) : (
            <RotateCcw />
          )}
          {run.totals ? "Preview again" : "Preview"}
        </Button>
      </form>
    </SectionCard>
  )
}

function ProgressCard({ run }: { run: ImportRun }) {
  const stage = run.progress?.stage ?? "queued"
  const done = run.progress?.done ?? 0
  const total = run.progress?.total ?? 0
  const fraction = total > 0 ? Math.min(1, done / total) : null

  return (
    <SectionCard
      title={run.status === "importing" ? "Importing…" : "Previewing…"}
      description="This runs on the server: you can leave the page and come back."
    >
      <div className="space-y-2">
        <p className="flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin text-primary" />
          {STAGE_LABEL[stage] ?? stage}
          {total > 0 && (
            <span className="text-muted-foreground">
              · {num(done)} of {num(total)}
            </span>
          )}
          {total === 0 && done > 0 && (
            <span className="text-muted-foreground">
              · {num(done)} rows read
            </span>
          )}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full bg-primary transition-[width] ${fraction === null ? "w-1/3 animate-pulse" : ""}`}
            style={
              fraction === null ? undefined : { width: `${fraction * 100}%` }
            }
          />
        </div>
      </div>
    </SectionCard>
  )
}

function Summary({
  run,
  onImported,
}: {
  run: ImportRun
  onImported: (run: ImportRun) => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const t = run.totals!
  const toCreate = t.results.imported ?? 0
  const toMerge = t.results.merged ?? 0
  const toImport = toCreate + toMerge
  const skipped =
    (t.results.skipped_existing_email ?? 0) +
    (t.results.skipped_duplicate_email ?? 0) +
    (t.results.skipped_invalid_email ?? 0) +
    (t.results.skipped_bad_password ?? 0) +
    (t.results.error ?? 0)
  const historyTotal =
    t.history.funding +
    t.history.number +
    t.history.boosting +
    (t.history.data ?? 0)
  const done = run.imported

  const cards: StatCardItem[] = [
    {
      label: done ? "Customers imported" : "Customers to import",
      value: num(toImport),
      note:
        [
          toMerge > 0 && `${num(toMerge)} into existing accounts`,
          t.results.already_imported &&
            `${num(t.results.already_imported)} were already here`,
        ]
          .filter(Boolean)
          .join(" · ") || `of ${num(t.rows_read)} in the file`,
      icon: Users,
    },
    {
      label: "Skipped",
      value: num(skipped),
      note: "see the Skipped list",
      icon: UserX,
      tone: skipped > 0 ? "warning" : "default",
    },
    {
      label: done ? "Balances credited" : "Balances to credit",
      value: usd(Number(t.balances.usd_credited)),
      note: `${naira(t.balances.ngn_carried)} · ${num(t.balances.users_with_balance)} customers`,
      icon: Wallet,
    },
    {
      label: "Earlier history",
      value: num(historyTotal),
      note: `${num(t.history.funding)} funding · ${num(historyTotal - t.history.funding)} orders`,
      icon: History,
    },
  ]

  // A newer export of customers already here: mainly new figures.
  const updating = toImport === 0 && !!t.report

  const runImport = async () => {
    const ok = await confirm({
      title: updating
        ? "Update from this export?"
        : `Import ${num(toImport)} customers?`,
      description: updating ? (
        <span>
          Everyone in this file is already here. This replaces the old sales in
          the profit analysis with the {num(t.report!.orders)} in this file, and
          adds new history and bank accounts. A customer imported earlier
          without an opening balance is credited one if they have a balance in
          this file.
        </span>
      ) : (
        <span>
          This creates {num(toCreate)} accounts
          {toMerge > 0 &&
            `, adds ${num(toMerge)} customers to the accounts they already have here`}
          , credits {usd(Number(t.balances.usd_credited))} in opening balances
          at ₦{run.ngn_per_usd} per $1, links {num(t.accounts.linked)} old bank
          accounts and copies {num(historyTotal)} history records
          {t.report &&
            `, and loads ${num(t.report.orders)} old sales into the profit analysis (replacing any loaded before)`}
          . It can't be undone. Make sure the old site is in maintenance so no
          balance changes after this export.
        </span>
      ),
      confirmLabel: "Import",
      requireText: "IMPORT",
      onConfirm: async () => {
        onImported(await startImport(run.id))
      },
    })
    if (ok)
      toast.info(
        "Import started",
        "It runs in the background; this page shows its progress."
      )
  }

  return (
    <div className="space-y-4">
      <StatCards items={cards} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Money and accounts">
          <DetailList
            items={[
              ["Rate", `₦${run.ngn_per_usd} per $1`],
              [
                "Balances not carried over",
                `${num(t.balances.not_carried_count)} customers · ${naira(t.balances.not_carried_ngn)} (under ₦${Number(run.min_balance_ngn).toLocaleString()})`,
              ],
              [
                "Negative balances (set to $0)",
                num(t.balances.negative_zeroed),
              ],
              [
                "Old bank accounts linked",
                `${num(t.accounts.linked)} (PocketFi ${num(t.accounts.pocketfi)} · PaymentPoint ${num(t.accounts.paymentpoint)})`,
              ],
              ["Old bank accounts already taken", num(t.accounts.taken)],
            ]}
          />
        </SectionCard>
        <SectionCard title="Accounts">
          <DetailList
            items={[
              ["Usernames changed to fit the rules", num(t.usernames_changed)],
              ["Referrals kept", num(t.referrals.linked)],
              [
                "Referrals not kept (bonus already paid)",
                num(t.referrals.already_rewarded),
              ],
              ["Imported as suspended", num(t.profile.suspended)],
              ["Staff rights removed", num(t.profile.staff_rights_dropped)],
              [
                "API access removed (ask again here)",
                num(t.profile.api_access_dropped),
              ],
              ["No usable phone number", num(t.profile.no_phone)],
            ]}
          />
        </SectionCard>
      </div>
      {t.report && (
        <SectionCard
          title="Old sales for the profit analysis"
          description="Every completed order and deposit in the file, by the old site's own rules, including those of skipped customers. Check a month against its Profit Analysis after importing."
        >
          <DetailList
            items={[
              [
                "Days",
                t.report.first_day && t.report.last_day
                  ? `${calendarDay(t.report.first_day)} to ${calendarDay(t.report.last_day)}`
                  : "None",
              ],
              ["Completed orders", num(t.report.orders)],
              ["Sales", naira(t.report.sales_ngn)],
              ["Supplier cost", naira(t.report.cost_ngn)],
              ["Profit", naira(t.report.profit_ngn)],
              ["Funding", naira(t.report.funding_ngn)],
              [
                "Rate for dollar figures",
                `₦${t.report.ngn_per_usd} per $1 (Settings → User import)`,
              ],
            ]}
          />
        </SectionCard>
      )}
      {done ? (
        <Notice title="Imported">
          {num(toImport)} customers were imported
          {run.finished_at ? ` on ${dateTime(run.finished_at)}` : ""}, with{" "}
          {num(t.history_inserted)} history records.{" "}
          {run.has_file
            ? "Delete the file when you're done checking."
            : "The uploaded file has been deleted from the server."}
        </Notice>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-5">
          <div>
            <p className="font-heading font-semibold">3. Import</p>
            <p className="text-sm text-muted-foreground">
              Previewed {run.previewed_at ? dateTime(run.previewed_at) : ""}.
              Customers aren't emailed.
            </p>
          </div>
          <Button
            size="lg"
            onClick={runImport}
            disabled={toImport === 0 && !t.results.already_imported}
          >
            <CheckCircle2 />{" "}
            {updating ? "Update" : `Import ${num(toImport)} customers`}
          </Button>
        </div>
      )}
    </div>
  )
}

/* ---------------------------------- Rows ------------------------------------ */

function RowsTable({ run }: { run: ImportRun }) {
  const [group, setGroup] = React.useState<ImportRowGroup>("all")
  const [search, setSearch] = React.useState("")
  const [query, setQuery] = React.useState("")
  const [page, setPage] = React.useState(1)
  const [rows, setRows] = React.useState<ImportRow[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const key = JSON.stringify([run.id, run.status, group, query, page])

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  React.useEffect(() => {
    const ctrl = new AbortController()
    listImportRows(run.id, { group, q: query, page, per_page: 50 }, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
      })
      .catch(() => undefined)
      .finally(() => !ctrl.signal.aborted && setSettledKey(key))
    return () => ctrl.abort()
  }, [key, run.id, group, query, page])

  const loading = settledKey !== key

  const columns: Column<ImportRow>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">
            {r.username ?? r.old_username}
            {r.username &&
              r.old_username &&
              r.username !== r.old_username.toLowerCase() && (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  (was {r.old_username})
                </span>
              )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {r.email ?? "—"} · #{r.legacy_id}
          </p>
        </div>
      ),
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      cell: (r) => (
        <div className="tabular-nums">
          <p>{r.balance_usd !== null ? usd(Number(r.balance_usd)) : "—"}</p>
          <p className="text-xs text-muted-foreground">
            {naira(r.balance_ngn)}
          </p>
        </div>
      ),
    },
    {
      id: "history",
      header: "Earlier history",
      cell: (r) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {num(r.funding_count)} funding · {num(r.number_count)} numbers ·{" "}
          {num(r.boosting_count)} boosting · {num(r.data_count ?? 0)} data
        </span>
      ),
    },
    {
      id: "accounts",
      header: "Bank accounts",
      align: "right",
      cell: (r) => <span className="tabular-nums">{r.accounts}</span>,
    },
    {
      id: "result",
      header: "What happens",
      cell: (r) => (
        <div className="max-w-72 space-y-1">
          <Badge tone={RESULT_TONE[r.result]}>{r.result_label}</Badge>
          {r.note && (
            <p className="text-xs break-words text-muted-foreground">
              {r.note}
            </p>
          )}
        </div>
      ),
    },
  ]

  return (
    <SectionCard
      title="Customers"
      description="Sorted by balance, highest first."
    >
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(r) => r.legacy_id}
        minWidth={900}
        caption="Customers in the export"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? 50,
          loading,
          onPageChange: setPage,
        }}
        empty={{
          title: "No customers match",
          description: "Try another filter or search.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Username, email or old ID"
            />
            <Segmented
              label="Show"
              value={group}
              onChange={(g) => {
                setGroup(g)
                setPage(1)
              }}
              options={[
                { value: "all", label: "All" },
                {
                  value: "imported",
                  label: run.imported ? "Imported" : "Will import",
                },
                { value: "skipped", label: "Skipped" },
                { value: "existing", label: "Already here" },
              ]}
            />
          </>
        }
      />
    </SectionCard>
  )
}

function PastImports({
  runs,
  current,
  onOpen,
}: {
  runs: ImportRun[]
  current: ImportRun | null
  onOpen: (run: ImportRun) => void
}) {
  const past = runs.filter((r) => r.id !== current?.id)
  if (past.length === 0) return null

  return (
    <SectionCard title="Earlier imports">
      <ul className="divide-y">
        {past.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Landmark className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {r.file_name ?? `Import #${r.id}`}
              </span>
              <Badge tone={r.imported ? "success" : "neutral"}>
                {r.imported ? "Imported" : r.status}
              </Badge>
            </span>
            <span className="flex items-center gap-3 text-muted-foreground">
              {r.totals && (
                <span>
                  {num(
                    (r.totals.results.imported ?? 0) +
                      (r.totals.results.merged ?? 0)
                  )}{" "}
                  customers
                </span>
              )}
              <span>{dateTime(r.finished_at ?? r.started_at)}</span>
              <Button variant="ghost" size="sm" onClick={() => onOpen(r)}>
                Open
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}
