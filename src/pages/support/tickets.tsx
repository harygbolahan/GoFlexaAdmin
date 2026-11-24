import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Eye, Paperclip, X } from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { Button, buttonVariants } from "@/components/ui/button"
import { Select } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Notice, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { humanize } from "@/data/common"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import { usePublicConfig } from "@/lib/api/config"
import {
  listTickets,
  TICKET_STATUS_LABEL,
  ticketNumber,
  useTicketStats,
  type AdminTicket,
  type TicketFilters,
  type TicketSort,
  type TicketStats,
} from "@/lib/api/support"
import { useStaff } from "@/pages/support/staff"
import { dateTime, num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const POLL_MS = 30_000

type View =
  | "active"
  | "needs_reply"
  | "waiting"
  | "unassigned"
  | "mine"
  | "closed"
  | "all"

const VIEWS: { key: View; label: string; count: (s: TicketStats) => number }[] =
  [
    {
      key: "active",
      label: "Active",
      count: (s) => s.open + s.awaiting_staff + s.awaiting_user,
    },
    { key: "needs_reply", label: "Needs reply", count: (s) => s.needs_reply },
    {
      key: "waiting",
      label: "Waiting on customer",
      count: (s) => s.awaiting_user,
    },
    { key: "unassigned", label: "Unassigned", count: (s) => s.unassigned },
    { key: "mine", label: "Mine", count: (s) => s.mine },
    { key: "closed", label: "Closed", count: (s) => s.closed },
    {
      key: "all",
      label: "All",
      count: (s) => s.open + s.awaiting_staff + s.awaiting_user + s.closed,
    },
  ]

const SORTS: { value: TicketSort; label: string }[] = [
  { value: "queue", label: "Waiting longest" },
  { value: "newest", label: "Latest activity" },
  { value: "oldest", label: "First opened" },
]

/** "Nov 22, 3:04 PM" or "3 min ago" for the last hour. */
export function since(iso: string | null): string {
  if (!iso) return "—"
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`
  return dateTime(iso)
}

export function useCategoryLabel() {
  const config = usePublicConfig()
  const categories = config?.support?.categories ?? []
  return {
    categories,
    label: (key: string) =>
      categories.find((c) => c.key === key)?.label ?? humanize(key),
  }
}

export function TicketsListPage() {
  usePageTitle("Support tickets")
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()
  const { staff, me } = useStaff()
  const { categories, label: categoryLabel } = useCategoryLabel()
  const stats = useTicketStats(POLL_MS)

  const q = params.get("q") ?? ""
  const view = (params.get("view") ?? "active") as View
  const category = params.get("category") ?? "all"
  const assignee = params.get("assignee") ?? "all"
  const sort = (params.get("sort") ?? "queue") as TicketSort
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminTicket[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)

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

  // New customer replies show up without a reload.
  React.useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [])

  const viewFilters: Partial<TicketFilters> = {
    active: {},
    needs_reply: { status: "open,awaiting_staff" },
    waiting: { status: "awaiting_user" },
    unassigned: { assigned_to: "none" },
    mine: { assigned_to: me ? String(me.id) : "none" },
    closed: { status: "closed" },
    all: { status: "all" },
  }[view]

  const filters: TicketFilters = {
    q: q || undefined,
    category: category === "all" ? undefined : category,
    ...(assignee !== "all" && view !== "mine" && view !== "unassigned"
      ? { assigned_to: assignee }
      : {}),
    ...viewFilters,
    sort: sort === "queue" ? undefined : sort,
    page,
    per_page: perPage,
  }
  // "Mine" waits for the staff list, so it never shows unassigned tickets by mistake.
  const ready = view !== "mine" || staff !== null
  const requestKey = JSON.stringify(filters)
  const loading = !ready || settledKey !== requestKey

  React.useEffect(() => {
    if (!ready) return
    const ctrl = new AbortController()
    listTickets(JSON.parse(requestKey) as TicketFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load tickets."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey, ready, tick])

  const columns: Column<AdminTicket>[] = [
    {
      id: "ticket",
      header: "Ticket",
      cell: (t) => <TicketSummary ticket={t} categoryLabel={categoryLabel} />,
    },
    {
      id: "customer",
      header: "Customer",
      cell: (t) => <CustomerCell user={t.user} userId={t.user.id} />,
    },
    {
      id: "status",
      header: "Status",
      cell: (t) => <TicketStatusBadge ticket={t} />,
    },
    {
      id: "assignee",
      header: "Assigned to",
      cell: (t) =>
        t.assigned_to ? (
          <span className="whitespace-nowrap">
            {t.assigned_to.full_name || `@${t.assigned_to.username}`}
            {me?.id === t.assigned_to.id && (
              <span className="ml-1 text-xs text-muted-foreground">(me)</span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        ),
    },
    {
      id: "reply",
      header: "Last reply",
      serverSort: "newest",
      cell: (t) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {since(t.last_reply_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" || category !== "all" || assignee !== "all" || sort !== "queue"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support tickets"
        description="Customer questions and problems. The queue shows who has waited longest first."
      />

      <div
        role="tablist"
        aria-label="Ticket views"
        className="-mx-4 flex scrollbar-thin gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {VIEWS.map((v) => {
          const active = view === v.key
          const count = stats ? v.count(stats) : null
          return (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setParam("view", v.key, "active")}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {v.label}
              {count !== null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] tabular-nums",
                    active
                      ? "bg-primary-foreground/20"
                      : v.key === "needs_reply" && count > 0
                        ? "bg-primary/12 text-primary"
                        : "bg-muted"
                  )}
                >
                  {num(count)}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {error && (
        <Notice tone="danger" title="Couldn't load tickets">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(t) => t.uuid}
        rowHref={(t) => `/support/${t.uuid}`}
        minWidth={1000}
        caption="Support tickets"
        empty={{
          title:
            filtersActive || view !== "active"
              ? "No tickets here"
              : "The queue is empty",
          description:
            filtersActive || view !== "active"
              ? "Try another view or clear the filters."
              : "New tickets from customers will show up here.",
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
          sort: sort === "queue" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "queue", "queue"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Subject, ticket number or customer"
            />
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <Select
                aria-label="Filter by category"
                value={category}
                onChange={(e) => setParam("category", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by assignee"
                value={assignee}
                disabled={view === "mine" || view === "unassigned"}
                onChange={(e) => setParam("assignee", e.target.value)}
                className="w-full sm:w-44"
              >
                <option value="all">Anyone</option>
                <option value="none">Unassigned</option>
                {(staff ?? []).map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                    {me?.id === s.id ? " (me)" : ""}
                  </option>
                ))}
              </Select>
              <div className={cn(!filtersActive && "col-span-2 sm:col-span-1")}>
                <Select
                  aria-label="Sort tickets"
                  value={sort}
                  onChange={(e) => setParam("sort", e.target.value, "queue")}
                  className="w-full sm:w-44"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              {filtersActive && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setSearch("")
                    setParams(view === "active" ? {} : { view }, {
                      replace: true,
                    })
                  }}
                >
                  <X /> Clear filters
                </Button>
              )}
            </div>
          </>
        }
        actions={(t) => <OpenLink ticket={t} />}
        mobileCard={(t) => (
          <TicketCard ticket={t} categoryLabel={categoryLabel} />
        )}
      />
    </div>
  )
}

/** Status in staff words: "Waiting on us" rather than "awaiting staff". */
export function TicketStatusBadge({
  ticket,
}: {
  ticket: Pick<AdminTicket, "status">
}) {
  return (
    <StatusBadge
      status={ticket.status}
      label={TICKET_STATUS_LABEL[ticket.status]}
    />
  )
}

function TicketSummary({
  ticket: t,
  categoryLabel,
}: {
  ticket: AdminTicket
  categoryLabel: (key: string) => string
}) {
  const last = t.last_message
  return (
    <div className="min-w-0">
      <Link
        to={`/support/${t.uuid}`}
        className="line-clamp-1 max-w-80 font-semibold text-primary hover:underline"
      >
        {t.subject}
      </Link>
      <p className="text-xs text-muted-foreground">
        #{ticketNumber(t.uuid)} · {categoryLabel(t.category)}
        {t.messages_count !== undefined &&
          ` · ${num(t.messages_count)} message${t.messages_count === 1 ? "" : "s"}`}
      </p>
      {last && (
        <p className="mt-0.5 line-clamp-1 max-w-80 text-xs text-muted-foreground">
          <span
            className={cn(
              "font-medium",
              last.is_staff ? "text-foreground/70" : "text-foreground"
            )}
          >
            {last.is_staff ? `${last.author ?? "Staff"}:` : "Customer:"}
          </span>{" "}
          {last.attachments > 0 && (
            <Paperclip className="mr-0.5 inline size-3" />
          )}
          {last.snippet || (last.attachments > 0 ? "Attachment" : "")}
        </p>
      )}
    </div>
  )
}

function OpenLink({
  ticket,
  stretch = false,
}: {
  ticket: AdminTicket
  stretch?: boolean
}) {
  return (
    <Link
      to={`/support/${ticket.uuid}`}
      className={cn(
        buttonVariants({ variant: "outline", size: stretch ? "sm" : "xs" }),
        stretch && "w-full"
      )}
      aria-label={`Open ticket ${ticketNumber(ticket.uuid)}`}
    >
      <Eye /> Open
    </Link>
  )
}

function TicketCard({
  ticket,
  categoryLabel,
}: {
  ticket: AdminTicket
  categoryLabel: (key: string) => string
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <TicketSummary ticket={ticket} categoryLabel={categoryLabel} />
        <TicketStatusBadge ticket={ticket} />
      </div>
      <CustomerCell user={ticket.user} userId={ticket.user.id} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/40 p-3 text-[13px]">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Assigned to</dt>
          <dd className="truncate font-medium">
            {ticket.assigned_to
              ? ticket.assigned_to.full_name ||
                `@${ticket.assigned_to.username}`
              : "Unassigned"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Last reply</dt>
          <dd className="truncate font-medium">
            {since(ticket.last_reply_at)}
          </dd>
        </div>
      </dl>
      <OpenLink ticket={ticket} stretch />
    </div>
  )
}
