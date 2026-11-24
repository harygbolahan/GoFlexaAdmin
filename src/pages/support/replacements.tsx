import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCcw,
  Undo2,
} from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { Button, buttonVariants } from "@/components/ui/button"
import { Field, Select, Textarea } from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { DetailList, Notice, PageHeader } from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import {
  ApiError,
  errorMessage,
  fieldErrors,
  type PageMeta,
} from "@/lib/api/client"
import { orderNumber } from "@/lib/api/orders"
import {
  REPLACEMENT_STATUS_LABEL,
  REPLACEMENT_VIEWS,
  announceReplacementChange,
  isOpenClaim,
  listReplacements,
  resolveReplacement,
  useReplacementStats,
  type Replacement,
  type ReplacementAction,
  type ReplacementView,
  type ResolveInput,
} from "@/lib/api/replacements"
import { dateTime, fullDateTime, money, num, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const REFRESH_MS = 30_000

const SORTS = [
  { value: "queue", label: "Longest waiting" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const

type Sort = (typeof SORTS)[number]["value"]

const price = (r: Replacement) =>
  money(Number(r.unit_price.amount), r.unit_price.currency)

function warrantyText(r: Replacement): { text: string; ended: boolean } | null {
  if (!r.warranty_until) return null
  const ended = new Date(r.warranty_until).getTime() <= Date.now()
  return {
    ended,
    text: ended
      ? `Warranty ended ${timeAgo(r.warranty_until)}`
      : `Warranty until ${dateTime(r.warranty_until)}`,
  }
}

export function ReplacementsPage() {
  usePageTitle("Replacements")
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()
  const view = (params.get("view") ?? "waiting") as ReplacementView
  const sort = (params.get("sort") ?? "queue") as Sort
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const [rows, setRows] = React.useState<Replacement[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [canRefund, setCanRefund] = React.useState(true)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [target, setTarget] = React.useState<Replacement | null>(null)

  const setParam = React.useCallback(
    (key: string, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      if (search.trim() !== q) setParam("q", search.trim())
    }, 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  React.useEffect(() => {
    const id = window.setInterval(() => setVersion((v) => v + 1), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])

  const queryKey = JSON.stringify([view, sort, page, q])
  const loading = !loadedKey.startsWith(queryKey)

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([view, sort, page, q])
    listReplacements(
      { view, sort, q: q || undefined, page, per_page: perPage },
      ctrl.signal
    )
      .then(({ data, meta, canRefund }) => {
        setRows(data)
        setMeta(meta)
        setCanRefund(canRefund)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(`${key}#${version}`))
    return () => ctrl.abort()
  }, [view, sort, page, q, version, perPage])

  const columns: Column<Replacement>[] = [
    {
      id: "order",
      header: "Order",
      cell: (r) => (
        <div className="min-w-0">
          <Link
            to={`/orders/${r.order_uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{orderNumber(r.order_uuid)}
          </Link>
          <p
            className="max-w-56 truncate text-xs text-muted-foreground"
            title={r.order_description ?? undefined}
          >
            {r.order_description ?? "Accounts"}
          </p>
          <p className="text-xs text-muted-foreground">
            Account {r.credential_position}
            {r.order_quantity > 1 ? ` of ${r.order_quantity}` : ""} · {price(r)}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (r) => <CustomerCell user={r.user} userId={r.user_id} />,
    },
    {
      id: "supplier",
      header: "Supplier",
      cell: (r) => (
        <div className="min-w-0">
          <p className="whitespace-nowrap">
            {r.provider?.slug ?? `#${r.provider_id}`}
          </p>
          {r.supplier_order_ref && (
            <p
              className="max-w-36 truncate font-mono text-[11px] text-muted-foreground"
              title="Supplier order reference"
            >
              {r.supplier_order_ref}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "reason",
      header: "Report",
      cell: (r) => (
        <div className="max-w-72 space-y-0.5">
          <p className="line-clamp-2 text-[13px]" title={r.reason}>
            {r.reason}
          </p>
          {r.admin_note && (
            <p
              className="line-clamp-1 text-xs text-muted-foreground"
              title={r.admin_note}
            >
              Note: {r.admin_note}
            </p>
          )}
          {r.customer_message && (
            <p
              className="line-clamp-1 text-xs text-muted-foreground"
              title={r.customer_message}
            >
              To customer: {r.customer_message}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => {
        const w = isOpenClaim(r) ? warrantyText(r) : null
        return (
          <div className="space-y-1">
            <StatusBadge
              status={r.status}
              label={REPLACEMENT_STATUS_LABEL[r.status]}
            />
            {!isOpenClaim(r) && r.resolved_at && (
              <p
                className="text-xs whitespace-nowrap text-muted-foreground"
                title={fullDateTime(r.resolved_at)}
              >
                {r.resolved_by_name ? `${r.resolved_by_name} · ` : ""}
                {timeAgo(r.resolved_at)}
              </p>
            )}
            {w && (
              <p
                className={cn(
                  "text-xs whitespace-nowrap",
                  w.ended ? "text-warning" : "text-muted-foreground"
                )}
              >
                {w.text}
              </p>
            )}
          </div>
        )
      },
    },
    {
      id: "reported",
      header: "Reported",
      cell: (r) => (
        <span
          className="whitespace-nowrap text-muted-foreground"
          title={fullDateTime(r.created_at)}
        >
          {timeAgo(r.created_at)}
        </span>
      ),
    },
  ]

  const filtered = view !== "waiting" || Boolean(q)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account replacements"
        description="Customers who reported a delivered account within its warranty. Replace it, refund it or decline, and the customer is told."
      />
      <ReplacementStatCards />
      {!canRefund && (
        <Notice tone="info" title="Refunds are left to admins">
          You can wait on the supplier, replace or decline. An admin can refund,
          or allow assistants to in settings.
        </Notice>
      )}
      {error ? (
        <Notice tone="danger" title="Couldn't load claims">
          {errorMessage(error)}{" "}
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </Notice>
      ) : null}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(r) => r.id}
        minWidth={1080}
        caption="Warranty claims"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p)),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1")
          },
        }}
        empty={{
          title: filtered ? "No claims match" : "Nothing waiting",
          description: filtered
            ? "Try other filters."
            : "Reported accounts show up here.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Order number, customer or supplier ref"
            />
            <Select
              aria-label="Show"
              value={view}
              onChange={(e) =>
                setParam(
                  "view",
                  e.target.value === "waiting" ? "" : e.target.value
                )
              }
              className="w-48"
            >
              {REPLACEMENT_VIEWS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.value === "waiting"
                    ? "Waiting (open + supplier)"
                    : v.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Sort"
              value={sort}
              onChange={(e) =>
                setParam(
                  "sort",
                  e.target.value === "queue" ? "" : e.target.value
                )
              }
              className="w-44"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(r) => (
          <div className="flex items-center justify-end gap-1">
            {isOpenClaim(r) && (
              <Button size="sm" variant="outline" onClick={() => setTarget(r)}>
                Resolve
              </Button>
            )}
            <Link
              to={`/orders/${r.order_uuid}`}
              aria-label={`Open order #${orderNumber(r.order_uuid)}`}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            >
              <ExternalLink />
            </Link>
          </div>
        )}
      />

      <ResolveDialog
        claim={target}
        canRefund={canRefund}
        onClose={() => setTarget(null)}
        onChanged={() => {
          announceReplacementChange()
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

/* ---------------------------------- Stats --------------------------------- */

/** Shares the sidebar badge's counts (refreshed each minute and on every change here). */
function ReplacementStatCards() {
  const stats = useReplacementStats()
  const items: StatCardItem[] | null = stats && [
    {
      label: "Open",
      value: num(stats.open),
      note: "need a first answer",
      icon: AlertTriangle,
      tone: stats.open > 0 ? "warning" : "default",
    },
    {
      label: "Waiting on supplier",
      value: num(stats.supplier_pending),
      note: "raised with the supplier",
      icon: Clock,
    },
    {
      label: "Replaced, 30 days",
      value: num(stats.last_30_days.replaced),
      note: `${num(stats.last_30_days.refunded)} refunded`,
      icon: CheckCircle2,
    },
    {
      label: "Declined, 30 days",
      value: num(stats.last_30_days.rejected),
      note: "customer was told why",
      icon: Ban,
    },
  ]
  return <StatCards items={items} />
}

/* --------------------------------- Resolve -------------------------------- */

const ACTIONS: {
  value: ReplacementAction
  label: string
  hint: string
  icon: React.ElementType
}[] = [
  {
    value: "supplier_pending",
    label: "Wait on the supplier",
    hint: "Keeps the claim open. The customer isn't told yet.",
    icon: Clock,
  },
  {
    value: "replace",
    label: "Send a replacement",
    hint: "Adds the new account to their order.",
    icon: RefreshCcw,
  },
  {
    value: "refund",
    label: "Refund this account",
    hint: "Returns one account's price to their wallet.",
    icon: Undo2,
  },
  {
    value: "reject",
    label: "Decline",
    hint: "The account goes back to delivered. Tell them why.",
    icon: Ban,
  },
]

type ResolveField = "account" | "message" | "note" | "form"

function ResolveDialog({
  claim,
  canRefund,
  onClose,
  onChanged,
}: {
  claim: Replacement | null
  canRefund: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const toast = useToast()
  const { isAdmin } = useAuth()
  const [action, setAction] = React.useState<ReplacementAction>("replace")
  const [account, setAccount] = React.useState("")
  const [message, setMessage] = React.useState("")
  const [note, setNote] = React.useState("")
  const [errors, setErrors] = React.useState<
    Partial<Record<ResolveField, string>>
  >({})
  const [busy, setBusy] = React.useState(false)
  const [shown, setShown] = React.useState<Replacement | null>(null)
  if (claim !== shown) {
    setShown(claim)
    if (claim) {
      setAction(claim.status === "open" ? "supplier_pending" : "replace")
      setAccount("")
      setMessage(claim.customer_message ?? "")
      setNote(claim.admin_note ?? "")
      setErrors({})
      setBusy(false)
    }
  }
  if (!claim) return null

  const actions = ACTIONS.filter(
    (a) =>
      (a.value !== "supplier_pending" || claim.status === "open") &&
      (a.value !== "refund" || canRefund)
  )
  const settles = action !== "supplier_pending"
  const w = warrantyText(claim)

  const submit = async () => {
    const local: Partial<Record<ResolveField, string>> = {}
    if (action === "replace" && account.trim().length < 3)
      local.account = "Paste the replacement account (at least 3 characters)."
    if (action === "reject" && message.trim().length < 3)
      local.message = "Tell the customer why (at least 3 characters)."
    if (Object.keys(local).length) {
      setErrors(local)
      return
    }
    const input: ResolveInput = { action }
    if (action === "replace") input.account = account.trim()
    const m = message.trim()
    if (m !== (claim.customer_message ?? "")) input.message = m || null
    const n = note.trim()
    if (n !== (claim.admin_note ?? "")) input.note = n || null
    setBusy(true)
    try {
      const saved = await resolveReplacement(claim.id, input)
      toast.success(
        saved.status === "supplier_pending"
          ? "Marked as waiting on the supplier"
          : `Claim ${REPLACEMENT_STATUS_LABEL[saved.status].toLowerCase()}`,
        saved.status === "supplier_pending"
          ? `Order #${orderNumber(saved.order_uuid)}. The customer is told when you settle it.`
          : `Order #${orderNumber(saved.order_uuid)}. The customer has been told.`
      )
      onChanged()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.warning("Already settled", "Someone else resolved this claim.")
        onChanged()
        onClose()
        return
      }
      const f = fieldErrors(err, {
        account: "account",
        message: "message",
        note: "note",
      } as const)
      setErrors(f && Object.keys(f).length ? f : { form: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Resolve claim"
      description={`Order #${orderNumber(claim.order_uuid)} · account ${claim.credential_position}`}
      icon={RefreshCcw}
      size="lg"
      locked={busy}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            variant={action === "reject" ? "destructive" : "default"}
            onClick={submit}
          >
            {busy && <Loader2 className="animate-spin" />}
            {ACTIONS.find((a) => a.value === action)?.label ?? "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        {errors.form && (
          <Notice tone="danger" title="Couldn't save">
            {errors.form}
          </Notice>
        )}
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-[13px] font-medium">Customer says</p>
          <p className="mt-1 text-sm whitespace-pre-line">{claim.reason}</p>
        </div>
        <DetailList
          items={[
            ["Order", claim.order_description ?? "Accounts"],
            ["Price per account", price(claim)],
            [
              "Supplier",
              `${claim.provider?.slug ?? `#${claim.provider_id}`}${claim.supplier_order_ref ? ` · ${claim.supplier_order_ref}` : ""}`,
            ],
            ["Reported", fullDateTime(claim.created_at)],
            ...(w ? [["Warranty", w.text] as [string, string]] : []),
          ]}
        />
        <p className="text-[13px] text-muted-foreground">
          <Link
            to={`/orders/${claim.order_uuid}`}
            className="font-medium text-primary hover:underline"
          >
            Open the order
          </Link>{" "}
          {isAdmin
            ? "to see the reported account and the timeline."
            : "for its timeline. Ask an admin if you need to see the account itself."}
        </p>

        <div
          className="space-y-2"
          role="radiogroup"
          aria-label="What happens next"
        >
          {actions.map((a) => (
            <button
              key={a.value}
              type="button"
              role="radio"
              aria-checked={action === a.value}
              onClick={() => {
                setAction(a.value)
                setErrors({})
              }}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                action === a.value
                  ? "border-primary bg-primary/5"
                  : "hover:bg-muted/50"
              )}
            >
              <a.icon
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  action === a.value ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span>
                <span className="block text-sm font-medium">{a.label}</span>
                <span className="block text-[13px] text-muted-foreground">
                  {a.value === "refund"
                    ? `Returns ${price(claim)} (one account's price) to their wallet. It can't be undone.`
                    : a.hint}
                </span>
              </span>
            </button>
          ))}
          {!canRefund && (
            <p className="text-xs text-muted-foreground">
              Refunds are left to admins.
            </p>
          )}
        </div>

        {action === "replace" && (
          <Field
            label="Replacement account"
            error={errors.account}
            hint="Stored encrypted and shown to the customer on their order."
          >
            <Textarea
              value={account}
              onChange={(e) => {
                setAccount(e.target.value)
                setErrors((x) => ({ ...x, account: undefined }))
              }}
              placeholder={"login:password:email:email_password"}
              className="font-mono text-[12px]"
              maxLength={2000}
              aria-invalid={Boolean(errors.account)}
            />
          </Field>
        )}
        <Field
          label={
            action === "reject"
              ? "Message to the customer"
              : "Message to the customer (optional)"
          }
          error={errors.message}
          hint={
            settles
              ? "Shown on their order and in the notification."
              : "Saved now and sent when you settle the claim."
          }
        >
          <Textarea
            value={message}
            onChange={(e) => {
              setMessage(e.target.value)
              setErrors((x) => ({ ...x, message: undefined }))
            }}
            maxLength={1000}
            placeholder={
              action === "reject"
                ? "e.g. We signed in with the details given and the account works."
                : "e.g. Sorry about that, your new account is on the order."
            }
            aria-invalid={Boolean(errors.message)}
          />
        </Field>
        <Field
          label="Internal note (optional)"
          error={errors.note}
          hint="Staff only. Never shown to the customer."
        >
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            placeholder="e.g. Raised with the supplier, ticket 4411"
          />
        </Field>
      </div>
    </Modal>
  )
}
