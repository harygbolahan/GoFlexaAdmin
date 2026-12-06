import * as React from "react"
import { QRCodeSVG } from "qrcode.react"
import {
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquareText,
  QrCode,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { ProductDetails } from "@/components/product-details"
import { Badge, Field, Input, Segmented, Textarea } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import {
  CopyButton,
  DetailList,
  JsonBlock,
  Mono,
  SectionCard,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { humanize } from "@/data/common"
import { errorMessage } from "@/lib/api/client"
import {
  revealCredentials,
  revealEsimProfile,
  type AccountDetails,
  type AdminOrderDetail,
  type BoostDetails,
  type DataDetails,
  type EsimDetails,
  type EsimProfile,
  type NumberDetails,
  type RevealedCredential,
} from "@/lib/api/orders"
import { dataSize, dateTime, fullDateTime, num } from "@/lib/format"
import { cn } from "@/lib/utils"

/* What each vertical's handler returned, laid out for that vertical. */

type Row = [React.ReactNode, React.ReactNode]

const text = (v: unknown): React.ReactNode =>
  v === null || v === undefined || v === "" ? "—" : String(v)

const code = (v: unknown, copy = false): React.ReactNode =>
  v === null || v === undefined || v === "" ? (
    "—"
  ) : (
    <Mono copy={copy}>{String(v)}</Mono>
  )

const yesNo = (v: boolean) => (v ? "Yes" : "No")

/** Drops rows whose value is empty, so cards only show what the order has. */
const present = (rows: Row[]): Row[] => rows.filter(([, v]) => v !== "—")

export function VerticalDetails({
  order,
  isAdmin,
}: {
  order: AdminOrderDetail
  isAdmin: boolean
}) {
  const d = order.details
  if (!d || Object.keys(d).length === 0) return null
  switch (order.vertical) {
    case "numbers":
      return <NumberCard d={d as unknown as NumberDetails} />
    case "boosting":
      return <BoostCard d={d as unknown as BoostDetails} />
    case "data":
      return <DataCard d={d as unknown as DataDetails} />
    case "esim":
      return (
        <>
          <EsimCard d={d as unknown as EsimDetails} />
          <EsimProfileCard
            order={order}
            d={d as unknown as EsimDetails}
            isAdmin={isAdmin}
          />
        </>
      )
    case "logs":
      return (
        <AccountCard
          order={order}
          d={d as unknown as AccountDetails}
          isAdmin={isAdmin}
        />
      )
    default:
      return (
        <SectionCard title="Details">
          <JsonBlock value={d} />
        </SectionCard>
      )
  }
}

/* --------------------------------- Numbers -------------------------------- */

function NumberCard({ d }: { d: NumberDetails }) {
  return (
    <SectionCard
      title="Number details"
      description="The number the supplier gave and every message it received."
    >
      <DetailList
        items={present([
          ["Type", humanize(d.type)],
          ["Service", text(d.service)],
          ["Country", text(d.country)],
          ["Phone number", code(d.phone_number, true)],
          ["Operator", text(d.operator)],
          ["Rental days", text(d.rental_days)],
          ["Area code", text(d.area_code)],
          ["Carrier", text(d.carrier)],
          [
            "Customer can cancel from",
            d.cancellable_from ? dateTime(d.cancellable_from) : "—",
          ],
          ["Service code", code(d.service_code)],
          ["Last supplier status", code(d.last_status_raw)],
        ])}
      />
      <div className="mt-4 border-t pt-4">
        <p className="mb-2 text-[13px] font-medium">
          Messages ({d.messages.length})
        </p>
        {d.messages.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">
            <MessageSquareText className="size-4" />
            No message received yet.
          </div>
        ) : (
          <ul className="space-y-2">
            {d.messages.map((m, i) => (
              <li key={i} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {m.code ? (
                    <span className="inline-flex items-center gap-1 font-mono text-lg font-semibold tracking-wider">
                      {m.code}
                      <CopyButton text={m.code} label="Code copied" />
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      No code
                    </span>
                  )}
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    {m.source && (
                      <Badge tone="neutral">{humanize(m.source)}</Badge>
                    )}
                    {dateTime(m.received_at)}
                  </span>
                </div>
                {m.text && (
                  <p className="mt-1.5 text-sm break-words text-muted-foreground">
                    {m.text}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  )
}

/* -------------------------------- Boosting -------------------------------- */

function BoostCard({ d }: { d: BoostDetails }) {
  const qty = d.quantity ?? 0
  const delivered =
    d.remains === null || qty === 0 ? null : Math.max(0, qty - d.remains)
  const pct = delivered === null ? null : Math.round((delivered / qty) * 100)
  const extra = Object.entries(d.fields ?? {})
  return (
    <SectionCard
      title="Boost details"
      description="The panel's progress for this order."
    >
      {pct !== null && (
        <div className="mb-4">
          <div className="mb-1.5 flex justify-between text-[13px]">
            <span className="font-medium">
              {num(delivered ?? 0)} of {num(qty)} delivered
            </span>
            <span className="text-muted-foreground tabular-nums">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
      <DetailList
        items={present([
          ["Service", text(d.service)],
          ["Category", text(d.category)],
          ["Type", d.type ? humanize(d.type) : "—"],
          [
            "Link",
            d.link ? (
              <a
                key="l"
                href={d.link}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex max-w-64 items-center gap-1 truncate font-medium text-primary hover:underline"
              >
                <span className="truncate">{d.link}</span>
                <ExternalLink className="size-3.5 shrink-0" />
              </a>
            ) : (
              "—"
            ),
          ],
          ["Quantity", d.quantity === null ? "—" : num(d.quantity)],
          ["Start count", d.start_count === null ? "—" : num(d.start_count)],
          ["Remains", d.remains === null ? "—" : num(d.remains)],
          ["Panel status", text(d.panel_status)],
          ...extra.map(([k, v]): Row => [
            humanize(k),
            typeof v === "object" ? JSON.stringify(v) : text(v),
          ]),
          [
            "Refill",
            !d.refill.supported
              ? "Not supported"
              : d.refill.last_requested_at
                ? `Last asked ${dateTime(d.refill.last_requested_at)}`
                : d.refill.available
                  ? "Available to the customer"
                  : "Not available now",
          ],
          [
            "Cancel",
            !d.cancel.supported
              ? "Not supported"
              : d.cancel.requested_at
                ? `Asked ${dateTime(d.cancel.requested_at)}`
                : d.cancel.available
                  ? "Available to the customer"
                  : "Not available now",
          ],
          ["Panel service ID", code(d.panel_service_id)],
          ["Refill ID", code(d.refill_id)],
        ])}
      />
    </SectionCard>
  )
}

/* ---------------------------------- Data ---------------------------------- */

function DataCard({ d }: { d: DataDetails }) {
  return (
    <SectionCard
      title="Data details"
      description="The bundle sent and what the supplier answered."
    >
      <DetailList
        items={present([
          ["Network", text(d.network)],
          ["Phone", code(d.phone, true)],
          [
            "Prefix matches network",
            d.prefix_matches ? (
              "Yes"
            ) : (
              <Badge key="p" tone="warning">
                No (ported number?)
              </Badge>
            ),
          ],
          ["Plan", text(d.plan)],
          ["Plan type", text(d.plan_type)],
          ["Size", d.size_mb ? dataSize(d.size_mb) : "—"],
          [
            "Validity",
            d.validity_days
              ? `${d.validity_days} day${d.validity_days === 1 ? "" : "s"}`
              : "—",
          ],
          ["Supplier plan ID", code(d.provider_plan_id)],
          ["Supplier network ID", code(d.provider_network_id)],
          ["Supplier request ID", code(d.provider_request_id, true)],
          ["Supplier status", code(d.provider_status_raw)],
        ])}
      />
      {d.provider_message && (
        <div className="mt-4 border-t pt-4">
          <p className="mb-1.5 text-[13px] font-medium">Supplier message</p>
          <p className="rounded-lg bg-muted px-3 py-2.5 text-sm break-words">
            {d.provider_message}
          </p>
        </div>
      )}
    </SectionCard>
  )
}

/* ---------------------------------- eSIM ---------------------------------- */

function EsimCard({ d }: { d: EsimDetails }) {
  return (
    <SectionCard
      title="eSIM details"
      description="The package and its profile state."
    >
      <DetailList
        items={present([
          ["Package", text(d.package)],
          ["Region", text(d.region)],
          ["Countries", d.countries?.length ? d.countries.join(", ") : "—"],
          ["Data", d.data_mb ? dataSize(d.data_mb) : "—"],
          [
            "Validity",
            d.validity_days
              ? `${d.validity_days} day${d.validity_days === 1 ? "" : "s"}`
              : "—",
          ],
          [
            "Profile",
            <StatusBadge
              key="s"
              status={d.profile_status}
              tone={d.profile_ready ? "success" : "warning"}
            />,
          ],
          ["ICCID", code(d.iccid, true)],
          ["SM-DP+ address", code(d.smdp_address)],
          ["Package code", code(d.package_code)],
          ["Supplier profile status", text(d.provider_profile_status)],
        ])}
      />
    </SectionCard>
  )
}

function useRevealGuard() {
  const confirm = useConfirm()
  return (what: string) =>
    confirm({
      title: `Reveal ${what}?`,
      description: "This is recorded in the audit log with your name.",
      confirmLabel: "Reveal",
      tone: "warning",
    })
}

function EsimProfileCard({
  order,
  d,
  isAdmin,
}: {
  order: AdminOrderDetail
  d: EsimDetails
  isAdmin: boolean
}) {
  const guard = useRevealGuard()
  const toast = useToast()
  const [profile, setProfile] = React.useState<EsimProfile | null>(null)
  const [busy, setBusy] = React.useState(false)

  const reveal = async () => {
    if (!(await guard("the eSIM profile"))) return
    setBusy(true)
    try {
      setProfile(await revealEsimProfile(order.uuid))
    } catch (err) {
      toast.error("Couldn't load the profile", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const lpa = profile
    ? (profile.qr_payload ??
      `LPA:1$${profile.smdp_address}$${profile.activation_code}`)
    : ""

  return (
    <SectionCard
      title="eSIM profile"
      description={
        isAdmin
          ? "QR code and activation data. Reading them is audited."
          : "Only admins can reveal the QR code and activation data."
      }
      action={
        isAdmin && d.profile_ready ? (
          profile ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProfile(null)}
            >
              <EyeOff /> Hide
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={reveal}
              disabled={busy}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Eye />} Reveal
            </Button>
          )
        ) : undefined
      }
    >
      {!d.profile_ready ? (
        <Placeholder icon={QrCode}>
          The supplier hasn't sent a profile yet.
        </Placeholder>
      ) : profile ? (
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="mx-auto shrink-0 rounded-xl border bg-white p-3 sm:mx-0">
            <QRCodeSVG value={lpa} size={144} />
          </div>
          <DetailList
            className="min-w-0 flex-1"
            items={present([
              ["SM-DP+ address", code(profile.smdp_address, true)],
              ["Activation code", code(profile.activation_code, true)],
              ["ICCID", code(profile.iccid, true)],
              ["LPA string", code(lpa, true)],
              ["Status", text(profile.profile_status)],
              [
                "Supplier QR",
                profile.qr_url ? (
                  <a
                    key="q"
                    href={profile.qr_url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    Open <ExternalLink className="size-3.5" />
                  </a>
                ) : (
                  "—"
                ),
              ],
            ])}
          />
        </div>
      ) : (
        <Placeholder icon={QrCode}>Profile hidden</Placeholder>
      )}
    </SectionCard>
  )
}

/* -------------------------------- Accounts -------------------------------- */

function AccountCard({
  order,
  d,
  isAdmin,
}: {
  order: AdminOrderDetail
  d: AccountDetails
  isAdmin: boolean
}) {
  const guard = useRevealGuard()
  const toast = useToast()
  const [revealed, setRevealed] = React.useState<RevealedCredential[] | null>(
    null
  )
  const [busy, setBusy] = React.useState(false)
  const byId = new Map((revealed ?? []).map((c) => [c.id, c]))

  const reveal = async () => {
    if (!(await guard("these account credentials"))) return
    setBusy(true)
    try {
      setRevealed(await revealCredentials(order.uuid))
    } catch (err) {
      toast.error("Couldn't load the credentials", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SectionCard
        title="Account details"
        description="The listing bought and its warranty."
      >
        <DetailList
          items={present([
            ["Listing", text(d.listing)],
            ["Delivered", `${num(d.delivered)} of ${num(d.quantity)}`],
            [
              "Warranty until",
              d.warranty_until ? fullDateTime(d.warranty_until) : "—",
            ],
            ["Under warranty", yesNo(d.under_warranty)],
            ["Supplier listing ID", code(d.supplier_listing_id)],
            ["Supplier order ref", code(d.supplier_order_ref, true)],
            [
              "Fields",
              d.field_keys?.length
                ? d.field_keys.map(humanize).join(", ")
                : "—",
            ],
          ])}
        />
      </SectionCard>

      <SectionCard
        title="Delivered credentials"
        description={
          isAdmin
            ? "Stored encrypted. Reading them is audited."
            : "Stored encrypted. Only admins can reveal them."
        }
        action={
          isAdmin && d.credentials.length > 0 ? (
            revealed ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRevealed(null)}
              >
                <EyeOff /> Hide
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={reveal}
                disabled={busy}
              >
                {busy ? <Loader2 className="animate-spin" /> : <Eye />} Reveal
              </Button>
            )
          ) : undefined
        }
      >
        {d.credentials.length === 0 ? (
          <Placeholder icon={KeyRound}>Nothing delivered yet.</Placeholder>
        ) : (
          <ul className="space-y-2">
            {d.credentials.map((c) => {
              const open = byId.get(c.id)
              return (
                <li key={c.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-medium">
                      Account {c.position}
                      {c.replaced_by && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          replaced by #{c.replaced_by}
                        </span>
                      )}
                    </span>
                    <StatusBadge status={c.status} />
                  </div>
                  {open ? (
                    <div className="mt-2 space-y-2">
                      <DetailList
                        items={open.fields.map((f): Row => [
                          f.label,
                          <Mono key={f.label} copy>
                            {f.value}
                          </Mono>,
                        ])}
                      />
                      <div className="flex items-start gap-1 rounded-md bg-muted px-2.5 py-2">
                        <code className="min-w-0 flex-1 font-mono text-[12px] break-all">
                          {open.raw}
                        </code>
                        <CopyButton text={open.raw} label="Account copied" />
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <KeyRound className="size-3.5" /> Hidden
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>

      {d.description && (
        <SectionCard
          title="Product details"
          description="What the customer reads, including how to log in to these accounts."
        >
          <ProductDetails text={d.description} />
        </SectionCard>
      )}
    </>
  )
}

function Placeholder({
  icon: Icon,
  children,
}: {
  icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">
      <Icon className="size-4 shrink-0" />
      {children}
    </div>
  )
}

/* --------------------------- Manual completion ---------------------------- */

export interface CompletionFields {
  /** Returns the payload, or an error message to show instead. */
  build: () => { payload?: Record<string, unknown>; error?: string }
  node: React.ReactNode
}

/**
 * The delivery a manual completion needs, by vertical. Accounts and eSIM
 * must carry what was delivered unless the order already has it; numbers
 * may add the code; boosting and data need only the reason.
 */
export function useCompletionFields(order: AdminOrderDetail): CompletionFields {
  const [accounts, setAccounts] = React.useState("")
  const [esimMode, setEsimMode] = React.useState<"lpa" | "parts">("lpa")
  const [lpa, setLpa] = React.useState("")
  const [smdp, setSmdp] = React.useState("")
  const [activation, setActivation] = React.useState("")
  const [iccid, setIccid] = React.useState("")
  const [smsCode, setSmsCode] = React.useState("")
  const [smsText, setSmsText] = React.useState("")

  const d = order.details ?? {}

  switch (order.vertical) {
    case "logs": {
      const delivered = Number((d as Partial<AccountDetails>).delivered ?? 0)
      const left = order.quantity - delivered
      return {
        build: () => {
          const lines = accounts
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
          if (lines.length === 0 && delivered === 0)
            return {
              error: "Paste the accounts that were delivered, one per line.",
            }
          if (lines.length > left)
            return {
              error: `Only ${left} more account${left === 1 ? "" : "s"} can be added to this order.`,
            }
          return lines.length ? { payload: { accounts: lines } } : {}
        },
        node: (
          <Field
            label={
              delivered === 0
                ? "Delivered accounts"
                : "Extra accounts (optional)"
            }
            hint={`One account per line, as the supplier gave it. ${num(delivered)} of ${num(order.quantity)} delivered so far.`}
          >
            <Textarea
              value={accounts}
              onChange={(e) => setAccounts(e.target.value)}
              placeholder="login:password:recovery"
              className="min-h-28 font-mono text-[12px]"
              spellCheck={false}
            />
          </Field>
        ),
      }
    }
    case "esim": {
      const ready = Boolean((d as Partial<EsimDetails>).profile_ready)
      return {
        build: () => {
          if (esimMode === "lpa") {
            const v = lpa.trim()
            if (!v)
              return ready
                ? {}
                : { error: "Enter the LPA string from the supplier." }
            if (!/^LPA:1\$/i.test(v))
              return { error: "An LPA string starts with LPA:1$." }
            return {
              payload: {
                lpa: v,
                ...(iccid.trim() ? { iccid: iccid.trim() } : {}),
              },
            }
          }
          if (!smdp.trim() && !activation.trim())
            return ready
              ? {}
              : { error: "Enter the SM-DP+ address and activation code." }
          if (!smdp.trim()) return { error: "Enter the SM-DP+ address." }
          return {
            payload: {
              smdp_address: smdp.trim(),
              activation_code: activation.trim(),
              ...(iccid.trim() ? { iccid: iccid.trim() } : {}),
            },
          }
        },
        node: (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-medium">
                {ready ? "Replace profile (optional)" : "eSIM profile"}
              </span>
              <Segmented
                label="Profile format"
                value={esimMode}
                onChange={setEsimMode}
                options={[
                  { value: "lpa", label: "LPA string" },
                  { value: "parts", label: "Address + code" },
                ]}
              />
            </div>
            {esimMode === "lpa" ? (
              <Field label="LPA string">
                <Input
                  value={lpa}
                  onChange={(e) => setLpa(e.target.value)}
                  placeholder="LPA:1$smdp.example.com$ACTIVATION-CODE"
                  className="font-mono text-[12px]"
                  spellCheck={false}
                />
              </Field>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="SM-DP+ address">
                  <Input
                    value={smdp}
                    onChange={(e) => setSmdp(e.target.value)}
                    spellCheck={false}
                  />
                </Field>
                <Field label="Activation code">
                  <Input
                    value={activation}
                    onChange={(e) => setActivation(e.target.value)}
                    spellCheck={false}
                  />
                </Field>
              </div>
            )}
            <Field label="ICCID (optional)">
              <Input
                value={iccid}
                onChange={(e) => setIccid(e.target.value)}
                inputMode="numeric"
              />
            </Field>
          </div>
        ),
      }
    }
    case "numbers":
      return {
        build: () => {
          const payload: Record<string, string> = {}
          if (smsCode.trim()) payload.code = smsCode.trim()
          if (smsText.trim()) payload.text = smsText.trim()
          return Object.keys(payload).length ? { payload } : {}
        },
        node: (
          <div className={cn("grid gap-3")}>
            <Field
              label="Code received (optional)"
              hint="Shown to the customer as the SMS code."
            >
              <Input
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value)}
                inputMode="numeric"
                maxLength={32}
              />
            </Field>
            <Field label="Message text (optional)">
              <Input
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                maxLength={500}
              />
            </Field>
          </div>
        ),
      }
    default:
      return { build: () => ({}), node: null }
  }
}
