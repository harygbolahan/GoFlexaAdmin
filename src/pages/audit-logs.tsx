import * as React from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { DetailList, JsonBlock, Mono, PageHeader } from "@/components/ui/page"
import { AUDIT_LOGS, type AuditLog } from "@/data/support"
import { usePageTitle } from "@/lib/hooks"
import { dateTime, fullDateTime } from "@/lib/format"

const show = (v: unknown) => (v === null || v === undefined ? "∅" : String(v))

/** One-line summary of what changed, e.g. "status: active → suspended". */
export function AuditSummary({ log }: { log: AuditLog }) {
  if (!log.changes) return <span className="text-muted-foreground">—</span>
  const entries = Object.entries(log.changes)
  const [field, [from, to]] = entries[0]
  return (
    <span className="text-[13px]">
      <span className="text-muted-foreground">{field}: </span>
      {show(from)} → <strong className="font-semibold">{show(to)}</strong>
      {entries.length > 1 && (
        <span className="text-muted-foreground">
          {" "}
          +{entries.length - 1} more
        </span>
      )}
    </span>
  )
}

export function AuditLogsPage() {
  usePageTitle("Audit log")
  const [q, setQ] = React.useState("")
  const [actor, setActor] = React.useState("all")
  const [subject, setSubject] = React.useState("all")
  const [selected, setSelected] = React.useState<AuditLog | null>(null)
  const [open, setOpen] = React.useState(false)

  const actors = [
    ...new Set(AUDIT_LOGS.map((a) => a.actor?.username).filter(Boolean)),
  ] as string[]
  const subjects = [...new Set(AUDIT_LOGS.map((a) => a.subject_type))]

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return AUDIT_LOGS.filter(
      (a) =>
        (actor === "all" || a.actor?.username === actor) &&
        (subject === "all" || a.subject_type === subject) &&
        (!needle ||
          a.action.toLowerCase().includes(needle) ||
          a.subject_id.toLowerCase().includes(needle))
    )
  }, [q, actor, subject])

  const openLog = (log: AuditLog) => {
    setSelected(log)
    setOpen(true)
  }

  const columns: Column<AuditLog>[] = [
    {
      id: "date",
      header: "When",
      sortValue: (a) => a.created_at,
      cell: (a) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(a.created_at)}
        </span>
      ),
    },
    {
      id: "action",
      header: "Action",
      sortValue: (a) => a.action,
      cell: (a) => (
        <button
          type="button"
          onClick={() => openLog(a)}
          className="font-mono text-[12px] font-semibold text-primary hover:underline"
        >
          {a.action}
        </button>
      ),
    },
    {
      id: "actor",
      header: "Done by",
      cell: (a) => (
        <span>
          {a.actor ? (
            a.actor.full_name
          ) : (
            <span className="text-muted-foreground">System</span>
          )}
        </span>
      ),
    },
    {
      id: "subject",
      header: "Subject",
      cell: (a) => (
        <span>
          {a.subject_type}{" "}
          <span className="font-mono text-[12px] text-muted-foreground">
            {a.subject_id.length > 12
              ? `${a.subject_id.slice(0, 8)}…`
              : a.subject_id}
          </span>
        </span>
      ),
    },
    { id: "changes", header: "Changes", cell: (a) => <AuditSummary log={a} /> },
  ]

  const filtersActive = q !== "" || actor !== "all" || subject !== "all"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="Every staff action and setting change: who, when, and what changed. Secrets are always masked."
      />

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(a) => a.id}
        initialSort={{ id: "date", dir: "desc" }}
        minWidth={820}
        caption="Audit log"
        empty={{
          title: "No entries match",
          description: "Try a different search or clear the filters.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search action or subject ID"
            />
            <Select
              aria-label="Filter by staff member"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              className="w-44"
            >
              <option value="all">Everyone</option>
              {actors.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-44"
            >
              <option value="all">All subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            {filtersActive && (
              <Button
                variant="ghost"
                onClick={() => {
                  setQ("")
                  setActor("all")
                  setSubject("all")
                }}
              >
                <X /> Clear
              </Button>
            )}
          </>
        }
      />

      <Modal
        open={open}
        onOpenChange={setOpen}
        side="right"
        title={selected?.action ?? "Audit entry"}
        description={selected ? fullDateTime(selected.created_at) : undefined}
      >
        {selected && (
          <div className="space-y-5 pb-4">
            <DetailList
              items={[
                [
                  "Done by",
                  selected.actor
                    ? `${selected.actor.full_name} (@${selected.actor.username})`
                    : "System",
                ],
                ["Subject", `${selected.subject_type} ${selected.subject_id}`],
                ["IP address", <Mono key="ip">{selected.ip}</Mono>],
                [
                  "Browser",
                  <span key="ua" className="text-[12px]">
                    {selected.user_agent}
                  </span>,
                ],
              ]}
            />
            <div>
              <h4 className="mb-2 font-heading text-sm font-semibold">
                Changes
              </h4>
              {selected.changes ? (
                <div className="divide-y rounded-xl border">
                  {Object.entries(selected.changes).map(
                    ([field, [from, to]]) => (
                      <div
                        key={field}
                        className="space-y-1 px-4 py-2.5 text-sm"
                      >
                        <p className="font-mono text-[12px] text-muted-foreground">
                          {field}
                        </p>
                        <p>
                          <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-destructive line-through">
                            {show(from)}
                          </span>{" "}
                          →{" "}
                          <span className="rounded bg-success/12 px-1.5 py-0.5 text-success">
                            {show(to)}
                          </span>
                        </p>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No field changes recorded.
                </p>
              )}
            </div>
            <div>
              <h4 className="mb-2 font-heading text-sm font-semibold">
                Raw entry
              </h4>
              <JsonBlock value={selected} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
