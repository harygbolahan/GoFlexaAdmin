import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  CheckCheck,
  FileText,
  Loader2,
  Paperclip,
  Send,
  UserCheck,
  UserX,
  X,
} from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  MenuItem,
  MenuSeparator,
  Textarea,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import {
  Avatar,
  DetailList,
  Notice,
  PageHeader,
  SectionCard,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import { usePublicConfig } from "@/lib/api/config"
import {
  listOrders,
  orderNumber,
  type AdminOrder,
} from "@/lib/api/orders"
import { OrderPanel } from "@/components/order-panel"
import {
  announceSupportChange,
  assignTicket,
  ATTACH_ACCEPT,
  ATTACH_ALLOWED,
  closeTicket,
  formatBytes,
  getTicket,
  replyTicket,
  ticketNumber,
  type AdminTicket,
  type TicketAttachment,
  type TicketMessage,
} from "@/lib/api/support"
import { NotFoundPage } from "@/pages/errors"
import {
  since,
  TicketStatusBadge,
  useCategoryLabel,
} from "@/pages/support/tickets"
import { useStaff } from "@/pages/support/staff"
import { dateTime, fullDateTime } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

/** Also keeps the signed attachment links fresh (they expire after minutes). */
const POLL_MS = 20_000

export function TicketDetailPage() {
  const { uuid = "" } = useParams()
  const [ticket, setTicket] = React.useState<AdminTicket | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getTicket(uuid, ctrl.signal)
      .then((t) => {
        setTicket(t)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [uuid, version])

  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  const open = ticket?.uuid === uuid && ticket.status !== "closed"
  React.useEffect(() => {
    if (!open) return
    const id = window.setInterval(reload, POLL_MS)
    return () => window.clearInterval(id)
  }, [open, reload])

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!ticket || ticket.uuid !== uuid) {
    return error ? (
      <Notice tone="danger" title="Couldn't load this ticket">
        {errorMessage(error)}{" "}
        <button
          type="button"
          onClick={reload}
          className="font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </Notice>
    ) : (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }
  return <TicketDetail ticket={ticket} onChange={setTicket} reload={reload} />
}

function TicketDetail({
  ticket,
  onChange,
  reload,
}: {
  ticket: AdminTicket
  onChange: (t: AdminTicket) => void
  reload: () => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const { staff, me } = useStaff()
  const { label: categoryLabel } = useCategoryLabel()
  const number = ticketNumber(ticket.uuid)
  const closed = ticket.status === "closed"
  const messages = ticket.messages ?? []
  usePageTitle(`#${number} ${ticket.subject}`)

  const update = (t: AdminTicket) => {
    onChange(t)
    announceSupportChange()
  }

  const assign = async (id: number | null) => {
    try {
      const next = await assignTicket(ticket.uuid, id)
      update(next)
      toast.success(
        id === null ? "Ticket unassigned" : "Ticket assigned",
        next.assigned_to
          ? `Now with ${next.assigned_to.full_name || `@${next.assigned_to.username}`}.`
          : undefined
      )
    } catch (err) {
      toast.error("Couldn't assign", errorMessage(err))
    }
  }

  const close = () =>
    confirm({
      title: `Close ticket #${number}?`,
      description:
        "The customer is told it was closed and can open a new ticket if the problem comes back. Closed tickets can't be replied to.",
      confirmLabel: "Close ticket",
      onConfirm: async () => {
        try {
          update(await closeTicket(ticket.uuid))
          toast.success("Ticket closed", "The customer was notified.")
        } catch (err) {
          toast.error("Couldn't close", errorMessage(err))
          throw err
        }
      },
    })

  const assigneeName = ticket.assigned_to
    ? ticket.assigned_to.full_name || `@${ticket.assigned_to.username}`
    : null

  // The order the customer linked, or one staff pick from their history.
  const [picked, setPicked] = React.useState<string | null>(null)
  const orderUuid = ticket.order_uuid ?? picked

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/support", label: "Support tickets" }}
        title={ticket.subject}
        meta={<TicketStatusBadge ticket={ticket} />}
        description={`#${number} · ${categoryLabel(ticket.category)} · opened ${dateTime(ticket.created_at)}`}
        actions={
          <>
            <DropdownMenu
              triggerLabel="Assign ticket"
              triggerClassName={buttonVariants({ variant: "outline" })}
              trigger={
                <>
                  <UserCheck />
                  {assigneeName ?? "Assign"}
                </>
              }
            >
              {me && ticket.assigned_to?.id !== me.id && (
                <>
                  <MenuItem icon={UserCheck} onClick={() => assign(me.id)}>
                    Assign to me
                  </MenuItem>
                  <MenuSeparator />
                </>
              )}
              {(staff ?? [])
                .filter(
                  (s) => s.id !== me?.id && s.id !== ticket.assigned_to?.id
                )
                .map((s) => (
                  <MenuItem
                    key={s.id}
                    icon={UserCheck}
                    onClick={() => assign(s.id)}
                  >
                    {s.name}
                    <span className="ml-1 text-xs text-muted-foreground capitalize">
                      {s.role}
                    </span>
                  </MenuItem>
                ))}
              {staff === null && <MenuItem disabled>Loading staff…</MenuItem>}
              <MenuSeparator />
              <MenuItem
                icon={UserX}
                disabled={!ticket.assigned_to}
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

      {ticket.status === "awaiting_user" && (
        <Notice title="Waiting on the customer">
          If they don't reply, the ticket closes on its own after the auto-close
          period set in Settings → Support.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <SectionCard
            title="Conversation"
            description={`${messages.length} message${messages.length === 1 ? "" : "s"}, oldest first.`}
          >
            {messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No messages.</p>
            ) : (
              <ol className="space-y-5">
                {messages.map((m) => (
                  <MessageItem
                    key={m.id}
                    message={m}
                    customer={ticket.user.full_name || ticket.user.username}
                  />
                ))}
              </ol>
            )}
          </SectionCard>

          {orderUuid && (
            <OrderPanel
              key={orderUuid}
              uuid={orderUuid}
              title={
                orderUuid === ticket.order_uuid
                  ? "Order they're asking about"
                  : "Order from their history"
              }
              onClear={picked ? () => setPicked(null) : undefined}
            />
          )}

          {closed ? (
            <SectionCard title="Ticket closed">
              <p className="text-sm text-muted-foreground">
                Closed {ticket.closed_at ? fullDateTime(ticket.closed_at) : ""}.
                The customer can open a new ticket if they need more help.
              </p>
            </SectionCard>
          ) : (
            <ReplyBox
              ticket={ticket}
              onSent={(t) => {
                update(t)
                toast.success("Reply sent", "The customer was notified.")
              }}
              onConflict={reload}
            />
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Customer">
            <div className="space-y-3">
              <CustomerCell user={ticket.user} userId={ticket.user.id} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium">
                <Link
                  to={`/users/${ticket.user.id}/orders`}
                  className="text-primary hover:underline"
                >
                  Orders
                </Link>
                <Link
                  to={`/users/${ticket.user.id}/wallet`}
                  className="text-primary hover:underline"
                >
                  Wallet
                </Link>
                <Link
                  to={`/support?view=all&q=${encodeURIComponent(ticket.user.username)}`}
                  className="text-primary hover:underline"
                >
                  All their tickets
                </Link>
              </div>
            </div>
          </SectionCard>

          {!ticket.order_uuid && (
            <CustomerOrders
              userId={ticket.user.id}
              current={picked}
              onPick={setPicked}
            />
          )}

          <SectionCard title="Details">
            <DetailList
              items={[
                ["Status", <TicketStatusBadge key="s" ticket={ticket} />],
                ["Category", categoryLabel(ticket.category)],
                ["Assigned to", assigneeName ?? "Unassigned"],
                ["Opened", fullDateTime(ticket.created_at)],
                ["Last reply", since(ticket.last_reply_at)],
                [
                  "Closed",
                  ticket.closed_at ? fullDateTime(ticket.closed_at) : "—",
                ],
                ["Ticket number", `#${number}`],
              ]}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------ Conversation ------------------------------- */

function MessageItem({
  message: m,
  customer,
}: {
  message: TicketMessage
  customer: string
}) {
  const name = m.is_staff ? (m.author ?? "Staff") : customer
  return (
    <li className={cn("flex gap-3", m.is_staff && "flex-row-reverse")}>
      <Avatar
        name={name}
        className={cn(
          "size-8 text-[11px]",
          m.is_staff &&
            "bg-primary text-primary-foreground dark:bg-primary dark:text-primary-foreground"
        )}
      />
      <div
        className={cn(
          "flex max-w-[85%] min-w-0 flex-col",
          m.is_staff && "items-end"
        )}
      >
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">
            {m.is_staff ? `@${name} (staff)` : name}
          </span>
          {" · "}
          <span title={fullDateTime(m.created_at)}>
            {dateTime(m.created_at)}
          </span>
        </p>
        {m.body && (
          <div
            className={cn(
              "mt-1 rounded-2xl px-4 py-2.5 text-left text-sm leading-5 break-words whitespace-pre-wrap",
              m.is_staff
                ? "rounded-tr-sm bg-primary/10"
                : "rounded-tl-sm bg-muted"
            )}
          >
            {m.body}
          </div>
        )}
        {m.attachments.length > 0 && (
          <ul
            className={cn(
              "mt-2 flex flex-wrap gap-2",
              m.is_staff && "justify-end"
            )}
          >
            {m.attachments.map((a, i) => (
              <AttachmentItem key={`${a.name}-${i}`} file={a} />
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

function AttachmentItem({ file }: { file: TicketAttachment }) {
  const image = file.mime.startsWith("image/")
  return (
    <li>
      <a
        href={file.url}
        target="_blank"
        rel="noreferrer noopener"
        className="group block overflow-hidden rounded-lg border bg-card text-xs transition-colors hover:border-primary"
        title={`${file.name} (${formatBytes(file.size)})`}
      >
        {image ? (
          <img
            src={file.url}
            alt={file.name}
            loading="lazy"
            className="h-28 w-40 object-cover"
          />
        ) : (
          <span className="flex h-16 w-40 items-center justify-center bg-muted text-muted-foreground">
            <FileText className="size-6" />
          </span>
        )}
        <span className="flex max-w-40 items-center gap-1 px-2 py-1.5">
          <span className="truncate group-hover:text-primary">{file.name}</span>
          <span className="shrink-0 text-muted-foreground">
            {formatBytes(file.size)}
          </span>
        </span>
      </a>
    </li>
  )
}

/* ---------------------------------- Reply ---------------------------------- */

function ReplyBox({
  ticket,
  onSent,
  onConflict,
}: {
  ticket: AdminTicket
  onSent: (t: AdminTicket) => void
  onConflict: () => void
}) {
  const toast = useToast()
  const config = usePublicConfig()
  const maxFiles = config?.support?.max_attachments ?? 3
  const maxMb = config?.support?.max_attachment_mb ?? 5
  const input = React.useRef<HTMLInputElement>(null)
  const [body, setBody] = React.useState("")
  const [files, setFiles] = React.useState<File[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState(false)
  const canSend = (body.trim() !== "" || files.length > 0) && !sending

  const pick = (list: FileList | null) => {
    const next = [...files]
    for (const file of Array.from(list ?? [])) {
      if (!ATTACH_ALLOWED.test(file.name)) {
        toast.error(
          "File not allowed",
          `${file.name}: only JPG, PNG, WebP and PDF.`
        )
      } else if (file.size > maxMb * 1024 * 1024) {
        toast.error("File too large", `${file.name} is over ${maxMb} MB.`)
      } else if (next.length >= maxFiles) {
        toast.error("Too many files", `Up to ${maxFiles} per message.`)
        break
      } else {
        next.push(file)
      }
    }
    setFiles(next)
    if (input.current) input.current.value = ""
  }

  const send = async () => {
    if (!canSend) return
    setSending(true)
    setError(null)
    try {
      onSent(await replyTicket(ticket.uuid, body.trim(), files))
      setBody("")
      setFiles([])
    } catch (err) {
      setError(errorMessage(err, "Couldn't send the reply."))
      if (err instanceof ApiError && err.status === 409) onConflict()
    } finally {
      setSending(false)
    }
  }

  return (
    <SectionCard
      title="Reply"
      description={
        ticket.assigned_to
          ? "The customer is notified. The ticket then waits on them."
          : "The customer is notified, and the ticket is assigned to you."
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <Textarea
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              send()
            }
          }}
          placeholder="Write a reply to the customer…"
          aria-label="Reply"
          maxLength={5000}
          className="min-h-32"
          disabled={sending}
        />
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {files.map((f, i) => (
              <li
                key={`${f.name}-${i}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-muted/50 py-1 pr-1 pl-3 text-xs"
              >
                <span className="truncate">{f.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {formatBytes(f.size)}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  disabled={sending}
                  onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {maxFiles > 0 ? (
            <>
              <input
                ref={input}
                type="file"
                multiple
                accept={ATTACH_ACCEPT}
                className="hidden"
                onChange={(e) => pick(e.target.files)}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={sending || files.length >= maxFiles}
                onClick={() => input.current?.click()}
              >
                <Paperclip /> Attach file
                <span className="font-normal text-muted-foreground">
                  ({files.length}/{maxFiles}, {maxMb} MB each)
                </span>
              </Button>
            </>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Ctrl + Enter to send
            </span>
            <Button type="submit" disabled={!canSend}>
              {sending ? <Loader2 className="animate-spin" /> : <Send />}
              Send reply
            </Button>
          </div>
        </div>
      </form>
    </SectionCard>
  )
}

/* ------------------------------- Related order ------------------------------ */

/** For tickets the customer didn't link to an order: their latest ones. */
function CustomerOrders({
  userId,
  current,
  onPick,
}: {
  userId: number
  current: string | null
  onPick: (uuid: string | null) => void
}) {
  const [orders, setOrders] = React.useState<AdminOrder[] | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listOrders({ user_id: userId, sort: "newest", per_page: 8 }, ctrl.signal)
      .then((page) => setOrders(page.data))
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [userId])

  return (
    <SectionCard
      title="Their recent orders"
      description="No order was linked. Pick one to see it here."
    >
      {orders === null ? (
        failed ? (
          <p className="text-sm text-muted-foreground">
            Couldn't load their orders.
          </p>
        ) : (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        )
      ) : orders.length === 0 ? (
        <p className="text-sm text-muted-foreground">No orders yet.</p>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {orders.map((o) => (
            <li key={o.uuid}>
              <button
                type="button"
                onClick={() => onPick(o.uuid === current ? null : o.uuid)}
                className={cn(
                  "flex w-full items-start justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-muted",
                  o.uuid === current && "bg-muted"
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">
                    #{orderNumber(o.uuid)} · {o.description}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {dateTime(o.created_at)}
                  </span>
                </span>
                <StatusBadge status={o.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
