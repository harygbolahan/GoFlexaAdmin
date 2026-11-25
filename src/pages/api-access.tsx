import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Code2,
  Loader2,
  ShieldOff,
} from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { Button } from "@/components/ui/button"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Field, Select, Textarea } from "@/components/ui/kit"
import { Modal } from "@/components/ui/modal"
import { DetailList, Notice, PageHeader } from "@/components/ui/page"
import { StatCards, type StatCardItem } from "@/components/ui/stat-cards"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  API_ACCESS_STATUS_LABEL,
  API_ACCESS_VIEWS,
  announceApiAccessChange,
  decideApiAccess,
  listApiAccess,
  useApiAccessStats,
  type ApiAccessDecision,
  type ApiAccessRequest,
  type ApiAccessView,
} from "@/lib/api/api-access"
import {
  ApiError,
  errorMessage,
  fieldErrors,
  type PageMeta,
} from "@/lib/api/client"
import type { ApiMoney } from "@/lib/api/dashboard"
import { fullDateTime, money, num, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const REFRESH_MS = 30_000

const SORTS = [
  { value: "queue", label: "Longest waiting" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const

type Sort = (typeof SORTS)[number]["value"]

const usd = (m: ApiMoney | undefined) =>
  m ? money(Number(m.amount), m.currency) : "—"

export function ApiAccessPage() {
  usePageTitle("API access")
  const [perPage, setPerPage] = usePerPage()
  const [params, setParams] = useSearchParams()
  const view = (params.get("status") ?? "pending") as ApiAccessView
  const sort = (params.get("sort") ?? "queue") as Sort
  const page = Number(params.get("page") ?? "1") || 1
  const q = params.get("q") ?? ""
  const [search, setSearch] = React.useState(q)

  const [version, setVersion] = React.useState(0)
  const [rows, setRows] = React.useState<ApiAccessRequest[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [target, setTarget] = React.useState<{
    request: ApiAccessRequest
    decision: "review" | "revoke"
  } | null>(null)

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
    listApiAccess(
      { view, sort, q: q || undefined, page, per_page: perPage },
      ctrl.signal
    )
      .then(({ data, meta }) => {
        setRows(data)
        setMeta(meta)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(`${key}#${version}`))
    return () => ctrl.abort()
  }, [view, sort, page, q, version, perPage])

  const columns: Column<ApiAccessRequest>[] = [
    {
      id: "customer",
      header: "Customer",
      cell: (r) => (
        <div className="space-y-1">
          <CustomerCell user={r.user} userId={r.user_id} />
          <p className="text-xs text-muted-foreground">
            {num(r.user_orders ?? 0)} orders ·{" "}
            {r.user_tier === "api_user"
              ? "API user"
              : r.user_tier === "reseller"
                ? "Reseller"
                : "End user"}
          </p>
        </div>
      ),
    },
    {
      id: "request",
      header: "What they want to build",
      cell: (r) => (
        <div className="max-w-80 space-y-0.5">
          <p className="line-clamp-2 text-[13px]" title={r.use_case}>
            {r.use_case}
          </p>
          {(r.website || r.expected_volume) && (
            <p className="line-clamp-1 text-xs text-muted-foreground">
              {[r.website, r.expected_volume].filter(Boolean).join(" · ")}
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
      id: "balance",
      header: "Wallet",
      cell: (r) => {
        const now = r.user_balance ? Number(r.user_balance.amount) : null
        const min = Number(r.min_balance.amount)
        const below = now !== null && now < min
        return (
          <div className="whitespace-nowrap">
            <p
              className={cn("font-medium", below && "text-warning")}
              title="Balance now"
            >
              {usd(r.user_balance)}
            </p>
            <p className="text-xs text-muted-foreground">
              {usd(r.balance_at_request)} when asked
            </p>
          </div>
        )
      },
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <div className="space-y-1">
          <StatusBadge
            status={r.status}
            label={API_ACCESS_STATUS_LABEL[r.status]}
          />
          {r.status !== "pending" && r.decided_at && (
            <p
              className="text-xs whitespace-nowrap text-muted-foreground"
              title={fullDateTime(r.decided_at)}
            >
              {r.decided_by_name ? `${r.decided_by_name} · ` : "Automatic · "}
              {timeAgo(r.decided_at)}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "requested",
      header: "Requested",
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

  const filtered = view !== "pending" || Boolean(q)

  return (
    <div className="space-y-6">
      <PageHeader
        title="API access requests"
        description="Customers who asked to use the developer API after funding their wallet to the minimum. Approve to move them to the API tier, or decline with a reason; they are told either way."
      />
      <ApiAccessStatCards />
      {error ? (
        <Notice tone="danger" title="Couldn't load requests">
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
        minWidth={980}
        caption="API access requests"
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
          title: filtered ? "No requests match" : "Nothing waiting",
          description: filtered
            ? "Try other filters."
            : "New requests show up here.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Username or email"
            />
            <Select
              aria-label="Show"
              value={view}
              onChange={(e) =>
                setParam(
                  "status",
                  e.target.value === "pending" ? "" : e.target.value
                )
              }
              className="w-40"
            >
              {API_ACCESS_VIEWS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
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
            {r.status === "pending" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTarget({ request: r, decision: "review" })}
              >
                Review
              </Button>
            )}
            {r.status === "approved" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTarget({ request: r, decision: "revoke" })}
              >
                Revoke
              </Button>
            )}
          </div>
        )}
      />

      <DecisionDialog
        target={target}
        onClose={() => setTarget(null)}
        onChanged={() => {
          announceApiAccessChange()
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

/* ---------------------------------- Stats --------------------------------- */

/** Shares the sidebar badge's counts (refreshed each minute and on every change here). */
function ApiAccessStatCards() {
  const stats = useApiAccessStats()
  const items: StatCardItem[] | null = stats && [
    {
      label: "Pending",
      value: num(stats.pending),
      note: "waiting for a decision",
      icon: AlertTriangle,
      tone: stats.pending > 0 ? "warning" : "default",
    },
    {
      label: "Approved, 30 days",
      value: num(stats.last_30_days.approved),
      note: `${num(stats.approved)} with access now`,
      icon: CheckCircle2,
    },
    {
      label: "Declined, 30 days",
      value: num(stats.last_30_days.rejected),
      note: "customer was told why",
      icon: Ban,
    },
    {
      label: "Minimum balance",
      value: usd(stats.min_balance),
      note: "change it in Settings → Developer API",
      icon: Code2,
    },
  ]
  return <StatCards items={items} />
}

/* -------------------------------- Decision -------------------------------- */

type DecisionField = "message" | "note" | "form"

function DecisionDialog({
  target,
  onClose,
  onChanged,
}: {
  target: { request: ApiAccessRequest; decision: "review" | "revoke" } | null
  onClose: () => void
  onChanged: () => void
}) {
  const toast = useToast()
  const [choice, setChoice] = React.useState<"approve" | "reject">("approve")
  const [message, setMessage] = React.useState("")
  const [note, setNote] = React.useState("")
  const [errors, setErrors] = React.useState<
    Partial<Record<DecisionField, string>>
  >({})
  const [busy, setBusy] = React.useState(false)
  const [shown, setShown] = React.useState<typeof target>(null)
  if (target !== shown) {
    setShown(target)
    if (target) {
      setChoice("approve")
      setMessage("")
      setNote(target.request.admin_note ?? "")
      setErrors({})
      setBusy(false)
    }
  }
  if (!target) return null

  const { request: r } = target
  const revoking = target.decision === "revoke"
  const decision: ApiAccessDecision = revoking ? "revoke" : choice
  const now = r.user_balance ? Number(r.user_balance.amount) : null
  const min = Number(r.min_balance.amount)
  const dropped = !revoking && now !== null && now < min

  const submit = async () => {
    if (decision === "reject" && message.trim().length < 3) {
      setErrors({ message: "Tell the customer why (at least 3 characters)." })
      return
    }
    setBusy(true)
    try {
      const saved = await decideApiAccess(r.id, decision, {
        message: message.trim() || null,
        note: note.trim() || null,
      })
      toast.success(
        decision === "approve"
          ? "API access approved"
          : decision === "reject"
            ? "Request declined"
            : "API access revoked",
        `@${saved.user.username} has been told.`
      )
      onChanged()
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.code === "API_ACCESS_NOT_PENDING") {
        toast.warning("Already decided", "Someone else handled this request.")
        onChanged()
        onClose()
        return
      }
      const f = fieldErrors(err, { message: "message", note: "note" } as const)
      setErrors(f && Object.keys(f).length ? f : { form: errorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={revoking ? "Revoke API access" : "Review request"}
      description={`@${r.user.username} · ${r.user.email}`}
      icon={revoking ? ShieldOff : Code2}
      size="lg"
      locked={busy}
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy || (decision === "approve" && dropped)}
            variant={decision === "approve" ? "default" : "destructive"}
            onClick={submit}
          >
            {busy && <Loader2 className="animate-spin" />}
            {decision === "approve"
              ? "Approve access"
              : decision === "reject"
                ? "Decline request"
                : "Revoke access"}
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
          <p className="text-[13px] font-medium">What they want to build</p>
          <p className="mt-1 text-sm whitespace-pre-line">{r.use_case}</p>
        </div>
        <DetailList
          items={[
            ["Website or app", r.website ?? "—"],
            ["Expected volume", r.expected_volume ?? "—"],
            ["Wallet now", usd(r.user_balance)],
            ["Wallet when asked", usd(r.balance_at_request)],
            ["Minimum then", usd(r.min_balance)],
            ["Orders so far", num(r.user_orders ?? 0)],
            ["Requested", fullDateTime(r.created_at)],
          ]}
        />
        <p className="text-[13px] text-muted-foreground">
          <Link
            to={`/users/${r.user_id}`}
            className="font-medium text-primary hover:underline"
          >
            Open the customer
          </Link>{" "}
          to see their orders, deposits and activity.
        </p>

        {dropped && (
          <Notice tone="warning" title="Their wallet is below the minimum now">
            They hold {usd(r.user_balance)} and the minimum is {usd(r.min_balance)}.
            You can&apos;t approve until they fund it again; decline with a
            message, or leave it pending.
          </Notice>
        )}

        {revoking ? (
          <Notice tone="warning" title="This takes API access away">
            They go back to their previous plan
            {r.from_tier ? ` (${r.from_tier.replace("_", " ")})` : ""}, every
            token they made stops working at once, and they can ask again.
          </Notice>
        ) : (
          <div
            className="grid gap-2 sm:grid-cols-2"
            role="radiogroup"
            aria-label="Decision"
          >
            {(
              [
                {
                  value: "approve",
                  label: "Approve",
                  hint: "Moves them to the API tier. They can create tokens.",
                  icon: CheckCircle2,
                },
                {
                  value: "reject",
                  label: "Decline",
                  hint: "They are told why and can ask again.",
                  icon: Ban,
                },
              ] as const
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={choice === o.value}
                onClick={() => {
                  setChoice(o.value)
                  setErrors({})
                }}
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  choice === o.value
                    ? "border-primary bg-primary/5"
                    : "hover:bg-muted/50"
                )}
              >
                <o.icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    choice === o.value
                      ? "text-primary"
                      : "text-muted-foreground"
                  )}
                />
                <span>
                  <span className="block text-sm font-medium">{o.label}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {o.hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}

        <Field
          label={
            decision === "reject"
              ? "Message to the customer"
              : "Message to the customer (optional)"
          }
          error={errors.message}
          hint="Shown on their Developer API page and in the notification."
        >
          <Textarea
            value={message}
            onChange={(e) => {
              setMessage(e.target.value)
              setErrors((x) => ({ ...x, message: undefined }))
            }}
            maxLength={1000}
            placeholder={
              decision === "reject"
                ? "e.g. Please tell us more about the app you are building."
                : decision === "revoke"
                  ? "e.g. Access was removed because of abuse of the API."
                  : "e.g. Welcome aboard. Start with a read-only token."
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
            placeholder="e.g. Known reseller, referred by support"
          />
        </Field>
      </div>
    </Modal>
  )
}
