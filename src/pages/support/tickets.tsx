import * as React from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  CheckCheck,
  Eye,
  MoreHorizontal,
  Paperclip,
  Send,
  UserCheck,
  UserX,
  X,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { DropdownMenu, MenuItem, Select, Textarea } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { useConfirm } from "@/components/ui/modal"
import {
  Avatar,
  DetailList,
  PageHeader,
  SectionCard,
  UserCell,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import { humanize, shortId } from "@/data/common"
import { orderByUuid } from "@/data/orders"
import {
  ticketByUuid,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  TICKETS,
  type Ticket,
  type TicketMessage,
} from "@/data/support"
import { userById } from "@/data/users"
import { NotFoundPage } from "@/pages/errors"
import { dateTime, fileSize, fullDateTime } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const categoryLabel = (key: string) =>
  TICKET_CATEGORIES.find((c) => c.key === key)?.label ?? humanize(key)

/** Staff user ids for the two demo roles. */
const STAFF = [
  { id: 1, name: "Mubarak Oyekanmi" },
  { id: 2, name: "Sade Williams" },
]

export function TicketsListPage() {
  usePageTitle("Support tickets")
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const meId = user?.role === "admin" ? 1 : 2

  const q = params.get("q") ?? ""
  const status = params.get("status") ?? "all"
  const category = params.get("category") ?? "all"
  const assigned = params.get("assigned") ?? "all"

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value && value !== "all") next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return TICKETS.filter((t) => {
      if (status !== "all" && t.status !== status) return false
      if (category !== "all" && t.category !== category) return false
      if (assigned === "me" && t.assigned_to !== meId) return false
      if (assigned === "unassigned" && t.assigned_to !== null) return false
      if (!needle) return true
      const u = userById(t.user_id)
      return [t.subject, u?.full_name ?? "", u?.username ?? ""].some((v) =>
        v.toLowerCase().includes(needle)
      )
    })
  }, [q, status, category, assigned, meId])

  const columns: Column<Ticket>[] = [
    {
      id: "subject",
      header: "Ticket",
      sortValue: (t) => t.subject.toLowerCase(),
      cell: (t) => (
        <div className="min-w-0">
          <Link
            to={`/support/${t.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            {t.subject}
          </Link>
          <p className="text-xs text-muted-foreground">
            #{shortId(t.uuid)} · {categoryLabel(t.category)}
          </p>
        </div>
      ),
    },
    {
      id: "user",
      header: "Customer",
      cell: (t) => <UserCell id={t.user_id} />,
    },
    {
      id: "status",
      header: "Status",
      sortValue: (t) => t.status,
      cell: (t) => <StatusBadge status={t.status} />,
    },
    {
      id: "assignee",
      header: "Assigned to",
      cell: (t) => {
        const a = STAFF.find((s) => s.id === t.assigned_to)
        return a ? (
          a.name
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        )
      },
    },
    {
      id: "reply",
      header: "Last reply",
      sortValue: (t) => t.last_reply_at,
      cell: (t) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(t.last_reply_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" || status !== "all" || category !== "all" || assigned !== "all"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support tickets"
        description="Customer questions and problems, newest activity first."
      />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(t) => t.uuid}
        initialSort={{ id: "reply", dir: "desc" }}
        minWidth={860}
        caption="Support tickets"
        empty={{
          title: "No tickets match",
          description: "Try a different search or clear the filters.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={(v) => setParam("q", v)}
              placeholder="Search subject or customer"
            />
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setParam("status", e.target.value)}
              className="w-44"
            >
              <option value="all">All statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setParam("category", e.target.value)}
              className="w-44"
            >
              <option value="all">All categories</option>
              {TICKET_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by assignee"
              value={assigned}
              onChange={(e) => setParam("assigned", e.target.value)}
              className="w-40"
            >
              <option value="all">Anyone</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
            </Select>
            {filtersActive && (
              <Button
                variant="ghost"
                onClick={() => setParams({}, { replace: true })}
              >
                <X /> Clear
              </Button>
            )}
          </>
        }
        actions={(t) => (
          <DropdownMenu
            triggerLabel={`Actions for ${t.subject}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Eye} onClick={() => navigate(`/support/${t.uuid}`)}>
              Open ticket
            </MenuItem>
          </DropdownMenu>
        )}
      />
    </div>
  )
}

/* --------------------------------- Detail --------------------------------- */

export function TicketDetailPage() {
  const { uuid } = useParams()
  const found = uuid ? ticketByUuid(uuid) : undefined
  if (!found) return <NotFoundPage />
  return <TicketDetail key={found.uuid} initial={found} />
}

function TicketDetail({ initial }: { initial: Ticket }) {
  const { user } = useAuth()
  const meId = user?.role === "admin" ? 1 : 2
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()
  const [ticket, setTicket] = React.useState(initial)
  const [reply, setReply] = React.useState("")
  const [sending, setSending] = React.useState(false)
  usePageTitle(ticket.subject)

  const customer = userById(ticket.user_id)
  const order = ticket.order_uuid ? orderByUuid(ticket.order_uuid) : undefined
  const closed = ticket.status === "closed"
  const assignee = STAFF.find((s) => s.id === ticket.assigned_to)

  const send = async () => {
    if (!reply.trim()) return
    setSending(true)
    await run({
      loading: "Sending reply…",
      success: "Reply sent. The customer was notified.",
    })
    const message: TicketMessage = {
      id: Date.now(),
      is_staff: true,
      author: user?.name.split(" ")[0] ?? "Support",
      body: reply.trim(),
      attachments: [],
      created_at: new Date().toISOString(),
    }
    setTicket((t) => ({
      ...t,
      status: "awaiting_user",
      assigned_to: t.assigned_to ?? meId,
      last_reply_at: message.created_at,
      messages: [...t.messages, message],
    }))
    setReply("")
    setSending(false)
  }

  const assign = (id: number | null) => {
    setTicket((t) => ({ ...t, assigned_to: id }))
    const name = STAFF.find((s) => s.id === id)?.name
    toast.success(
      id ? "Ticket assigned" : "Ticket unassigned",
      name ? `Assigned to ${name}.` : undefined
    )
  }

  const close = async () => {
    const ok = await confirm({
      title: "Close this ticket?",
      description:
        "The customer is told it was resolved. They can open a new ticket if the problem comes back.",
      confirmLabel: "Close ticket",
    })
    if (!ok) return
    await run({ loading: "Closing…", success: "Ticket closed" })
    setTicket((t) => ({
      ...t,
      status: "closed",
      closed_at: new Date().toISOString(),
    }))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/support", label: "Support tickets" }}
        title={ticket.subject}
        meta={<StatusBadge status={ticket.status} />}
        description={`#${shortId(ticket.uuid)} · ${categoryLabel(ticket.category)} · opened ${dateTime(ticket.created_at)}`}
        actions={
          <>
            <DropdownMenu
              triggerLabel="Assign ticket"
              triggerClassName={buttonVariants({ variant: "outline" })}
              trigger={
                <>
                  <UserCheck />{" "}
                  {assignee ? assignee.name.split(" ")[0] : "Assign"}
                </>
              }
            >
              {STAFF.map((s) => (
                <MenuItem
                  key={s.id}
                  icon={UserCheck}
                  onClick={() => assign(s.id)}
                >
                  {s.id === meId ? `${s.name} (me)` : s.name}
                </MenuItem>
              ))}
              <MenuItem
                icon={UserX}
                disabled={!assignee}
                onClick={() => assign(null)}
              >
                Unassign
              </MenuItem>
            </DropdownMenu>
            <Button variant="outline" disabled={closed} onClick={close}>
              <CheckCheck /> Close ticket
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Conversation">
            <ol className="space-y-4">
              {ticket.messages.map((m) => (
                <li
                  key={m.id}
                  className={cn("flex gap-3", m.is_staff && "flex-row-reverse")}
                >
                  <Avatar
                    name={m.author}
                    className={cn(
                      "size-8 text-[11px]",
                      m.is_staff &&
                        "bg-primary text-primary-foreground dark:bg-primary dark:text-primary-foreground"
                    )}
                  />
                  <div
                    className={cn(
                      "max-w-[85%] min-w-0",
                      m.is_staff && "text-right"
                    )}
                  >
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {m.is_staff ? `${m.author} (staff)` : m.author}
                      </span>
                      {" · "}
                      {fullDateTime(m.created_at)}
                    </p>
                    <div
                      className={cn(
                        "mt-1 inline-block rounded-2xl px-4 py-2.5 text-left text-sm leading-5",
                        m.is_staff ? "bg-primary/10" : "bg-muted"
                      )}
                    >
                      {m.body}
                    </div>
                    {m.attachments.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {m.attachments.map((a) => (
                          <li
                            key={a.name}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                          >
                            <Paperclip className="size-3" />
                            {a.name}
                            <span className="text-muted-foreground">
                              {fileSize(a.size)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </SectionCard>

          <SectionCard title={closed ? "Ticket closed" : "Reply"}>
            {closed ? (
              <p className="text-sm text-muted-foreground">
                This ticket was closed on {fullDateTime(ticket.closed_at!)}.
                Customers can open a new one.
              </p>
            ) : (
              <div className="space-y-3">
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write a reply to the customer…"
                  aria-label="Reply"
                  className="min-h-28"
                />
                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      toast.info(
                        "Attachments",
                        "File uploads are not part of this mock."
                      )
                    }
                  >
                    <Paperclip /> Attach file
                  </Button>
                  <Button disabled={!reply.trim() || sending} onClick={send}>
                    <Send /> Send reply
                  </Button>
                </div>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Customer">
            <div className="space-y-3">
              <UserCell id={ticket.user_id} />
              {customer && (
                <Link
                  to={`/users/${customer.id}`}
                  className="inline-block text-[13px] font-medium text-primary hover:underline"
                >
                  Open customer profile
                </Link>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Details">
            <DetailList
              items={[
                ["Status", <StatusBadge key="s" status={ticket.status} />],
                ["Category", categoryLabel(ticket.category)],
                ["Assigned to", assignee?.name ?? "Unassigned"],
                ["Opened", dateTime(ticket.created_at)],
                ["Last reply", dateTime(ticket.last_reply_at)],
                ["Messages", ticket.messages.length],
              ]}
            />
          </SectionCard>

          {order && (
            <SectionCard title="Related order">
              <div className="space-y-1">
                <Link
                  to={`/orders/${order.uuid}`}
                  className="font-semibold text-primary hover:underline"
                >
                  #{shortId(order.uuid)}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {order.description}
                </p>
                <StatusBadge status={order.status} />
              </div>
            </SectionCard>
          )}
        </div>
      </div>
    </div>
  )
}
