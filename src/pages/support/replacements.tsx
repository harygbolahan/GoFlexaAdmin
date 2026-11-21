import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, RefreshCcw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Select, Textarea } from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { Notice, PageHeader, UserCell } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useAuth } from "@/auth/auth"
import { providerById } from "@/data/catalog"
import { humanize, shortId } from "@/data/common"
import {
  REPLACEMENT_STATUSES,
  REPLACEMENTS,
  type Replacement,
  type ReplacementStatus,
} from "@/data/support"
import { dateTime } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

type Action = "supplier_pending" | "replace" | "refund" | "reject"

const ACTION_LABEL: Record<Action, string> = {
  supplier_pending: "Waiting on the supplier",
  replace: "Send a replacement account",
  refund: "Refund to wallet",
  reject: "Reject the request",
}
const ACTION_STATUS: Record<Action, ReplacementStatus> = {
  supplier_pending: "supplier_pending",
  replace: "replaced",
  refund: "refunded",
  reject: "rejected",
}

export function ReplacementsPage() {
  usePageTitle("Replacements")
  const { user } = useAuth()
  const [rows, setRows] = React.useState(REPLACEMENTS)
  const [status, setStatus] = React.useState<string>("all")
  const [target, setTarget] = React.useState<Replacement | null>(null)
  const [open, setOpen] = React.useState(false)

  const visible = rows.filter((r) => status === "all" || r.status === status)

  const columns: Column<Replacement>[] = [
    {
      id: "order",
      header: "Order",
      cell: (r) => (
        <div>
          <Link
            to={`/orders/${r.order_uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{shortId(r.order_uuid)}
          </Link>
          <p className="text-xs text-muted-foreground">
            {providerById(r.provider_id)?.label} · account #
            {r.credential_position}
          </p>
        </div>
      ),
    },
    {
      id: "user",
      header: "Customer",
      cell: (r) => <UserCell id={r.user_id} />,
    },
    {
      id: "reason",
      header: "Reason",
      cell: (r) => (
        <div className="max-w-64">
          <p className="line-clamp-2 text-[13px]">{r.reason}</p>
          {r.admin_note && (
            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
              Note: {r.admin_note}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (r) => r.status,
      cell: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: "date",
      header: "Requested",
      sortValue: (r) => r.created_at,
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(r.created_at)}
        </span>
      ),
    },
  ]

  const resolvable = (r: Replacement) =>
    r.status === "open" || r.status === "supplier_pending"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account replacements"
        description="Customers who reported a delivered account (within warranty) and need a replacement, refund or a no."
      />

      <DataTable
        rows={visible}
        columns={columns}
        getKey={(r) => r.id}
        initialSort={{ id: "date", dir: "desc" }}
        minWidth={860}
        caption="Replacement requests"
        empty={{
          title: "No replacement requests",
          description: "Reported accounts show up here.",
        }}
        toolbar={
          <>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-52"
            >
              <option value="all">All statuses</option>
              {REPLACEMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            {status !== "all" && (
              <Button variant="ghost" onClick={() => setStatus("all")}>
                <X /> Clear
              </Button>
            )}
          </>
        }
        actions={(r) =>
          resolvable(r) ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setTarget(r)
                setOpen(true)
              }}
            >
              Resolve
            </Button>
          ) : null
        }
      />

      <ResolveDialog
        open={open}
        onOpenChange={setOpen}
        request={target}
        by={user?.name.split(" ")[0].toLowerCase() ?? "staff"}
        onResolved={(id, action, note, by) =>
          setRows((list) =>
            list.map((r) =>
              r.id === id
                ? {
                    ...r,
                    status: ACTION_STATUS[action],
                    admin_note: note || r.admin_note,
                    resolved_by: action === "supplier_pending" ? null : by,
                    resolved_at:
                      action === "supplier_pending"
                        ? null
                        : new Date().toISOString(),
                  }
                : r
            )
          )
        }
      />
    </div>
  )
}

function ResolveDialog({
  open,
  onOpenChange,
  request,
  by,
  onResolved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  request: Replacement | null
  by: string
  onResolved: (id: number, action: Action, note: string, by: string) => void
}) {
  const run = useMockAction()
  const [action, setAction] = React.useState<Action>("replace")
  const [account, setAccount] = React.useState("")
  const [note, setNote] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setAction("replace")
      setAccount("")
      setNote("")
      setError(undefined)
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!request) return
    if (action === "replace" && account.trim().length < 3) {
      setError("Paste the replacement account details (at least 3 characters).")
      return
    }
    setBusy(true)
    await run({ loading: "Saving…", success: "Request updated" })
    onResolved(request.id, action, note.trim(), by)
    onOpenChange(false)
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Resolve replacement"
      description={
        request
          ? `Order #${shortId(request.order_uuid)}: ${request.reason}`
          : undefined
      }
      icon={RefreshCcw}
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button disabled={busy} onClick={submit}>
            {busy && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Field label="What happens next">
          <Select
            value={action}
            onChange={(e) => setAction(e.target.value as Action)}
          >
            {(Object.keys(ACTION_LABEL) as Action[]).map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a]}
              </option>
            ))}
          </Select>
        </Field>
        {action === "replace" && (
          <Field
            label="Replacement account"
            error={error}
            hint="Stored encrypted and shown to the customer on their order."
          >
            <Textarea
              value={account}
              onChange={(e) => {
                setAccount(e.target.value)
                setError(undefined)
              }}
              placeholder={"login: …\npassword: …"}
              className="font-mono text-[12px]"
              aria-invalid={Boolean(error)}
            />
          </Field>
        )}
        {action === "refund" && (
          <Notice tone="warning" title="Refunds the whole account price">
            The amount goes back to the customer's wallet and cannot be undone.
          </Notice>
        )}
        <Field label="Internal note (optional)">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Visible to staff only"
            maxLength={1000}
          />
        </Field>
      </div>
    </Modal>
  )
}
