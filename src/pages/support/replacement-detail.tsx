import * as React from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Ban, Clock, Loader2, RefreshCcw, Undo2 } from "lucide-react"
import { CustomerCell } from "@/components/customer-cell"
import { OrderPanel } from "@/components/order-panel"
import { Button } from "@/components/ui/button"
import { Field, Textarea } from "@/components/ui/kit"
import {
  DetailList,
  Notice,
  PageHeader,
  SectionCard,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  ApiError,
  errorMessage,
  fieldErrors,
} from "@/lib/api/client"
import { orderNumber } from "@/lib/api/orders"
import {
  REPLACEMENT_STATUS_LABEL,
  announceReplacementChange,
  getReplacement,
  isOpenClaim,
  resolveReplacement,
  type Replacement,
  type ReplacementAction,
  type ResolveInput,
} from "@/lib/api/replacements"
import { NotFoundPage } from "@/pages/errors"
import { fullDateTime, money, timeAgo, dateTime } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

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

/** One warranty claim as a page: the report, the order with its logins, and the resolution. */
export function ReplacementDetailPage() {
  const { id = "" } = useParams()
  const [params] = useSearchParams()
  const orderUuid = params.get("order") ?? ""
  const claimId = Number(id)
  const [claim, setClaim] = React.useState<Replacement | null>(null)
  const [canRefund, setCanRefund] = React.useState(true)
  const [missing, setMissing] = React.useState(false)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    if (!orderUuid || !Number.isInteger(claimId)) return
    const ctrl = new AbortController()
    getReplacement(claimId, orderUuid, ctrl.signal)
      .then((r) => {
        setClaim(r.claim)
        setCanRefund(r.canRefund)
        setMissing(r.claim === null)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [claimId, orderUuid, version])

  if (!orderUuid || !Number.isInteger(claimId) || missing)
    return <NotFoundPage />
  if (!claim) {
    return error ? (
      <Notice tone="danger" title="Couldn't load this claim">
        {errorMessage(error)}{" "}
        <button
          type="button"
          onClick={() => setVersion((v) => v + 1)}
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
  return <ClaimDetail claim={claim} canRefund={canRefund} onChange={setClaim} />
}

function ClaimDetail({
  claim,
  canRefund,
  onChange,
}: {
  claim: Replacement
  canRefund: boolean
  onChange: (c: Replacement) => void
}) {
  const number = orderNumber(claim.order_uuid)
  usePageTitle(`Claim · order #${number}`)
  const w = warrantyText(claim)
  const open = isOpenClaim(claim)

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/accounts/replacements", label: "Account replacements" }}
        title={`Order #${number} · account ${claim.credential_position}`}
        meta={
          <StatusBadge
            status={claim.status}
            label={REPLACEMENT_STATUS_LABEL[claim.status]}
          />
        }
        description={`${claim.order_description ?? "Accounts"} · reported ${fullDateTime(claim.created_at)}`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <SectionCard title="Customer says">
            <p className="text-sm break-words whitespace-pre-line">
              {claim.reason}
            </p>
          </SectionCard>

          <OrderPanel uuid={claim.order_uuid} title="Order and delivered logins" />

          {open ? (
            <ResolveForm
              key={claim.id}
              claim={claim}
              canRefund={canRefund}
              onSaved={onChange}
            />
          ) : (
            <SectionCard title="Resolution">
              <DetailList
                items={[
                  [
                    "Outcome",
                    <StatusBadge
                      key="s"
                      status={claim.status}
                      label={REPLACEMENT_STATUS_LABEL[claim.status]}
                    />,
                  ],
                  [
                    "Settled by",
                    claim.resolved_by_name
                      ? `${claim.resolved_by_name}${claim.resolved_at ? ` · ${fullDateTime(claim.resolved_at)}` : ""}`
                      : claim.resolved_at
                        ? fullDateTime(claim.resolved_at)
                        : "—",
                  ],
                  ["Told the customer", claim.customer_message ?? "—"],
                  ["Internal note", claim.admin_note ?? "—"],
                ]}
              />
            </SectionCard>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Customer">
            <div className="space-y-3">
              <CustomerCell user={claim.user} userId={claim.user_id} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium">
                <Link
                  to={`/users/${claim.user_id}/orders`}
                  className="text-primary hover:underline"
                >
                  Orders
                </Link>
                {claim.user?.username && (
                  <Link
                    to={`/support?view=all&q=${encodeURIComponent(claim.user.username)}`}
                    className="text-primary hover:underline"
                  >
                    Their tickets
                  </Link>
                )}
              </div>
            </div>
          </SectionCard>
          <SectionCard title="Claim">
            <DetailList
              items={[
                ["Order", claim.order_description ?? "Accounts"],
                [
                  "Account",
                  `${claim.credential_position}${claim.order_quantity > 1 ? ` of ${claim.order_quantity}` : ""}`,
                ],
                ["Price per account", price(claim)],
                [
                  "Supplier",
                  `${claim.provider?.slug ?? `#${claim.provider_id}`}${claim.supplier_order_ref ? ` · ${claim.supplier_order_ref}` : ""}`,
                ],
                ["Reported", timeAgo(claim.created_at)],
                ...(w ? [["Warranty", w.text] as [string, string]] : []),
              ]}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  )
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

function ResolveForm({
  claim,
  canRefund,
  onSaved,
}: {
  claim: Replacement
  canRefund: boolean
  onSaved: (c: Replacement) => void
}) {
  const toast = useToast()
  const navigate = useNavigate()
  const [action, setAction] = React.useState<ReplacementAction>(
    claim.status === "open" ? "supplier_pending" : "replace"
  )
  const [account, setAccount] = React.useState("")
  const [message, setMessage] = React.useState(claim.customer_message ?? "")
  const [note, setNote] = React.useState(claim.admin_note ?? "")
  const [errors, setErrors] = React.useState<
    Partial<Record<ResolveField, string>>
  >({})
  const [busy, setBusy] = React.useState(false)

  const actions = ACTIONS.filter(
    (a) =>
      (a.value !== "supplier_pending" || claim.status === "open") &&
      (a.value !== "refund" || canRefund)
  )
  const settles = action !== "supplier_pending"
  const back = () => navigate("/accounts/replacements")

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
      announceReplacementChange()
      const pending = saved.status === "supplier_pending"
      toast.success(
        pending
          ? "Marked as waiting on the supplier"
          : `Claim ${REPLACEMENT_STATUS_LABEL[saved.status].toLowerCase()}`,
        pending
          ? `Order #${orderNumber(saved.order_uuid)}. The customer is told when you settle it.`
          : `Order #${orderNumber(saved.order_uuid)}. The customer has been told.`
      )
      if (pending) onSaved(saved)
      else back()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        toast.warning("Already settled", "Someone else resolved this claim.")
        announceReplacementChange()
        back()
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
    <SectionCard
      title="Resolve claim"
      description="Check the logins above, then choose what happens next."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {errors.form && (
          <Notice tone="danger" title="Couldn't save">
            {errors.form}
          </Notice>
        )}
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

        <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" disabled={busy} onClick={back}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy}
            variant={action === "reject" ? "destructive" : "default"}
          >
            {busy && <Loader2 className="animate-spin" />}
            {ACTIONS.find((a) => a.value === action)?.label ?? "Save"}
          </Button>
        </div>
      </form>
    </SectionCard>
  )
}
