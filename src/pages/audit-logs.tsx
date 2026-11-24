import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Download, ExternalLink, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Input, Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import {
  DetailList,
  JsonBlock,
  Mono,
  Notice,
  PageHeader,
} from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { AuditChanges } from "@/components/audit-changes"
import { humanize } from "@/data/common"
import {
  getAuditFilters,
  isChangePair,
  listAuditLogs,
  type AuditEntry,
  type AuditFilterOptions,
  type AuditFilters,
  type AuditSort,
} from "@/lib/api/audit"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import { actorName, describeAudit, type AuditTone } from "@/lib/audit"
import { fullDateTime, num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const EXPORT_PAGE = 100
const EXPORT_CAP = 5000

const TONE_DOT: Record<AuditTone, string> = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
}

const whenFmt = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "empty"
  if (typeof v === "boolean") return v ? "yes" : "no"
  if (typeof v === "object") return JSON.stringify(v)
  return String(v)
}

/** "2026-11-23" → the end of that day, so the "until" date is included. */
const endOfDay = (date: string) => `${date}T23:59:59`

export function AuditLogsPage() {
  usePageTitle("Audit log")
  const [perPage, setPerPage] = usePerPage()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const actor = params.get("actor") ?? "all"
  const group = params.get("group") ?? "all"
  const subject = params.get("subject") ?? "all"
  const from = params.get("from") ?? ""
  const to = params.get("to") ?? ""
  const sort = (params.get("sort") ?? "newest") as AuditSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AuditEntry[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [options, setOptions] = React.useState<AuditFilterOptions | null>(null)
  const [selected, setSelected] = React.useState<AuditEntry | null>(null)
  const [open, setOpen] = React.useState(false)
  const [exporting, setExporting] = React.useState(false)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    if (search.trim() === q) return
    const id = window.setTimeout(() => setParam("q", search.trim(), ""), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  React.useEffect(() => {
    const ctrl = new AbortController()
    getAuditFilters(ctrl.signal)
      .then(setOptions)
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  const filters: AuditFilters = {
    q: q || undefined,
    actor: actor === "system" ? "system" : undefined,
    actor_id: actor !== "all" && actor !== "system" ? Number(actor) : undefined,
    action_group: group === "all" ? undefined : group,
    subject_type: subject === "all" ? undefined : subject,
    from: from || undefined,
    to: to ? endOfDay(to) : undefined,
    sort: sort === "newest" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAuditLogs(JSON.parse(requestKey) as AuditFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load the audit log."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const openEntry = (entry: AuditEntry) => {
    setSelected(entry)
    setOpen(true)
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      const all: AuditEntry[] = []
      let p = 1
      let last = 1
      do {
        const res = await listAuditLogs({
          ...filters,
          page: p,
          per_page: EXPORT_PAGE,
        })
        all.push(...res.data)
        last = res.meta.last_page
        p += 1
      } while (p <= last && all.length < EXPORT_CAP)

      const out = all.slice(0, EXPORT_CAP)
      const cell = (v: unknown) => {
        const s = v === null || v === undefined ? "" : String(v)
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
      }
      const header = [
        "id",
        "created_at",
        "action",
        "summary",
        "actor_username",
        "actor_email",
        "subject_type",
        "subject_id",
        "changes",
        "ip",
        "user_agent",
      ]
      const lines = out.map((e) =>
        [
          e.id,
          e.created_at,
          e.action,
          describeAudit(e).text,
          e.actor?.username ?? "system",
          e.actor?.email ?? "",
          e.subject_type ?? "",
          e.subject_id ?? "",
          e.changes ? JSON.stringify(e.changes) : "",
          e.ip ?? "",
          e.user_agent ?? "",
        ]
          .map(cell)
          .join(",")
      )
      const blob = new Blob([[header.join(","), ...lines].join("\n")], {
        type: "text/csv",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "audit-log.csv"
      a.click()
      URL.revokeObjectURL(url)
      toast.success(
        "Export ready",
        all.length > EXPORT_CAP || p <= last
          ? `The first ${num(EXPORT_CAP)} entries were saved. Narrow the filters to export the rest.`
          : `${num(out.length)} entr${out.length === 1 ? "y" : "ies"} saved to audit-log.csv.`
      )
    } catch (err) {
      toast.error("Export failed", errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const columns: Column<AuditEntry>[] = [
    {
      id: "date",
      header: "When",
      serverSort: "oldest",
      cell: (e) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {whenFmt(e.created_at)}
        </span>
      ),
    },
    {
      id: "what",
      header: "What happened",
      cell: (e) => {
        const d = describeAudit(e)
        return (
          <button
            type="button"
            onClick={() => openEntry(e)}
            className="flex min-w-0 items-start gap-2 text-left"
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                TONE_DOT[d.tone]
              )}
            />
            <span className="min-w-0">
              <span className="block font-medium hover:text-primary hover:underline">
                {d.text}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {e.action}
              </span>
            </span>
          </button>
        )
      },
    },
    {
      id: "subject",
      header: "Subject",
      cell: (e) => {
        if (!e.subject_type)
          return <span className="text-muted-foreground">—</span>
        const to = describeAudit(e).to
        const label = (
          <>
            {humanize(e.subject_type)}{" "}
            <span className="font-mono text-[12px] text-muted-foreground">
              {e.subject_id && e.subject_id.length > 12
                ? `${e.subject_id.slice(0, 8)}…`
                : e.subject_id}
            </span>
          </>
        )
        return to ? (
          <Link
            to={to}
            className="whitespace-nowrap hover:text-primary hover:underline"
          >
            {label}
          </Link>
        ) : (
          <span className="whitespace-nowrap">{label}</span>
        )
      },
    },
    {
      id: "changes",
      header: "Changes",
      cell: (e) => <AuditChanges changes={e.changes} />,
    },
  ]

  const filtersActive =
    q !== "" ||
    actor !== "all" ||
    group !== "all" ||
    subject !== "all" ||
    from !== "" ||
    to !== "" ||
    sort !== "newest"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="Every staff action and setting change: who, when, and what changed. Entries can't be edited, and secrets are always masked."
        actions={
          <Button
            variant="outline"
            onClick={exportCsv}
            disabled={exporting || (meta?.total ?? 0) === 0}
          >
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            Export CSV
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load the audit log">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(e) => e.id}
        minWidth={980}
        caption="Audit log"
        empty={{
          title: filtersActive ? "No entries match" : "Nothing logged yet",
          description: filtersActive
            ? "Try a different search or clear the filters."
            : "Staff actions and setting changes will show up here.",
        }}
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p), "1"),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1", "1")
          },
          sort: sort === "newest" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "newest", "newest"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Action, subject ID or staff member"
            />
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <Select
                aria-label="Filter by staff member"
                value={actor}
                onChange={(e) => setParam("actor", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">Everyone</option>
                {options?.has_system && <option value="system">System</option>}
                {options?.actors.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.full_name?.trim() || a.username}
                    {a.deleted ? " (deleted)" : ""}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by area"
                value={group}
                onChange={(e) => setParam("group", e.target.value)}
                className="w-full sm:w-40"
              >
                <option value="all">All areas</option>
                {options?.action_groups.map((g) => (
                  <option key={g} value={g}>
                    {humanize(g)}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by subject"
                value={subject}
                onChange={(e) => setParam("subject", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">All subjects</option>
                {options?.subject_types.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </Select>
              <Input
                type="date"
                aria-label="From"
                value={from}
                max={to || undefined}
                onChange={(e) => setParam("from", e.target.value, "")}
                className="w-full sm:w-40"
              />
              <Input
                type="date"
                aria-label="Until"
                value={to}
                min={from || undefined}
                onChange={(e) => setParam("to", e.target.value, "")}
                className="w-full sm:w-40"
              />
              <Select
                aria-label="Sort entries"
                value={sort}
                onChange={(e) => setParam("sort", e.target.value, "newest")}
                className="w-full sm:w-36"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </Select>
              {filtersActive && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setSearch("")
                    setParams({}, { replace: true })
                  }}
                >
                  <X /> Clear filters
                </Button>
              )}
            </div>
          </>
        }
      />

      <Modal
        open={open}
        onOpenChange={setOpen}
        side="right"
        title={selected ? describeAudit(selected).text : "Audit entry"}
        description={selected ? fullDateTime(selected.created_at) : undefined}
      >
        {selected && <EntryDetail entry={selected} />}
      </Modal>
    </div>
  )
}

function EntryDetail({ entry }: { entry: AuditEntry }) {
  const d = describeAudit(entry)
  const changes = Object.entries(entry.changes ?? {})

  return (
    <div className="space-y-5 pb-4">
      <DetailList
        items={[
          ["Action", <Mono key="a">{entry.action}</Mono>],
          [
            "Done by",
            entry.actor
              ? `${actorName(entry)} (@${entry.actor.username})`
              : "System",
          ],
          [
            "Subject",
            entry.subject_type ? (
              <span
                key="s"
                className="inline-flex flex-wrap items-center justify-end gap-2"
              >
                {humanize(entry.subject_type)} {entry.subject_id}
                {d.to && (
                  <Link
                    to={d.to}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    Open <ExternalLink className="size-3" />
                  </Link>
                )}
              </span>
            ) : (
              "—"
            ),
          ],
          ["IP address", entry.ip ? <Mono key="ip">{entry.ip}</Mono> : "—"],
          [
            "Browser",
            <span key="ua" className="text-[12px]">
              {entry.user_agent ?? "—"}
            </span>,
          ],
        ]}
      />
      <div>
        <h4 className="mb-2 flex items-center gap-2 font-heading text-sm font-semibold">
          Changes
          {changes.length > 0 && <Badge>{changes.length}</Badge>}
        </h4>
        {changes.length > 0 ? (
          <div className="divide-y rounded-xl border">
            {changes.map(([field, value]) => (
              <div key={field} className="space-y-1 px-4 py-2.5 text-sm">
                <p className="font-mono text-[12px] text-muted-foreground">
                  {field}
                </p>
                {isChangePair(value) ? (
                  <p className="break-words">
                    <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-destructive line-through">
                      {show(value.old)}
                    </span>{" "}
                    →{" "}
                    <span className="rounded bg-success/12 px-1.5 py-0.5 text-success">
                      {show(value.new)}
                    </span>
                  </p>
                ) : (
                  <p className="break-words">{show(value)}</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No field changes recorded.
          </p>
        )}
      </div>
      <div>
        <h4 className="mb-2 font-heading text-sm font-semibold">Raw entry</h4>
        <JsonBlock value={entry} />
      </div>
    </div>
  )
}
