import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, Pencil, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Field, Input } from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage, fieldErrors } from "@/lib/api/client"
import {
  FIVESIM_SLUG,
  listFxRates,
  saveFxRate,
  syncSmmPanel,
  toUsdPerUnit,
  type CurrencyUse,
  type FxRate,
  type MissingRate,
} from "@/lib/api/pricing"
import { syncNumberCatalog } from "@/lib/api/providers"
import { fullDateTime, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { PRICING_SUBNAV } from "./shared"

const SPREAD_WARN = 10
const BIG_MOVE = 0.1

const unitsText = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 4 })

const keyOfUse = (u: CurrencyUse) =>
  `${u.kind}:${u.panel_id ?? u.provider_id ?? ""}:${u.label}`

function UseBadges({ uses }: { uses: CurrencyUse[] }) {
  if (!uses.length)
    return <span className="text-xs text-muted-foreground">Not used</span>
  return (
    <div className="flex flex-wrap gap-1">
      {uses.map((u) => (
        <Badge
          key={keyOfUse(u)}
          tone={u.enabled ? "brand" : "neutral"}
          className={cn(!u.enabled && "opacity-70")}
        >
          <span
            title={`${u.applies === "at_sync" ? "Picks up a new rate at its next catalogue sync" : "Uses a new rate straight away"}${u.enabled ? "" : ". Switched off"}`}
          >
            {u.label}
            {u.applies === "at_sync" ? " · at sync" : ""}
            {u.enabled ? "" : " · off"}
          </span>
        </Badge>
      ))}
    </div>
  )
}

export function FxRatesPage() {
  usePageTitle("FX rates")
  const toast = useToast()

  const [rates, setRates] = React.useState<FxRate[] | null>(null)
  const [missing, setMissing] = React.useState<MissingRate[]>([])
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [dialog, setDialog] = React.useState<{
    rate: FxRate | null
    currency?: string
  } | null>(null)
  const [syncPrompt, setSyncPrompt] = React.useState<{
    currency: string
    uses: CurrencyUse[]
  } | null>(null)
  const [syncing, setSyncing] = React.useState<Record<string, "busy" | "done">>(
    {}
  )

  React.useEffect(() => {
    const ctrl = new AbortController()
    listFxRates(ctrl.signal)
      .then((r) => {
        setRates(r.rates)
        setMissing(r.missing)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [version])

  const sync = async (u: CurrencyUse) => {
    const key = keyOfUse(u)
    setSyncing((s) => ({ ...s, [key]: "busy" }))
    try {
      if (u.kind === "boosting" && u.panel_id) await syncSmmPanel(u.panel_id)
      else await syncNumberCatalog(FIVESIM_SLUG)
      setSyncing((s) => ({ ...s, [key]: "done" }))
      toast.success(
        "Sync queued",
        `${u.label} will be re-priced at the new rate in a few minutes.`
      )
    } catch (err) {
      setSyncing((s) => {
        const next = { ...s }
        delete next[key]
        return next
      })
      toast.error("Couldn't queue the sync", errorMessage(err))
    }
  }

  const columns: Column<FxRate>[] = [
    {
      id: "currency",
      header: "Currency",
      sortValue: (r) => r.currency,
      cell: (r) => <span className="font-semibold">{r.currency}</span>,
    },
    {
      id: "units",
      header: "1 USD =",
      align: "right",
      sortValue: (r) => Number(r.units_per_usd),
      cell: (r) => (
        <span className="tabular-nums">
          {unitsText(Number(r.units_per_usd))} {r.currency}
        </span>
      ),
    },
    {
      id: "usd",
      header: `1 unit =`,
      align: "right",
      cell: (r) => (
        <span className="text-muted-foreground tabular-nums">
          ${r.usd_per_unit}
        </span>
      ),
    },
    {
      id: "spread",
      header: "Spread",
      align: "right",
      sortValue: (r) => Number(r.spread_pct),
      cell: (r) => (
        <span
          className={cn(
            "tabular-nums",
            Number(r.spread_pct) > SPREAD_WARN && "font-medium text-warning"
          )}
        >
          {Number(r.spread_pct)}%
        </span>
      ),
    },
    {
      id: "used",
      header: "Used by",
      cell: (r) => <UseBadges uses={r.used_by} />,
    },
    {
      id: "updated",
      header: "Updated",
      sortValue: (r) => r.updated_at ?? "",
      cell: (r) =>
        r.updated_at ? (
          <span
            className="whitespace-nowrap text-muted-foreground"
            title={fullDateTime(r.updated_at)}
          >
            {timeAgo(r.updated_at)}
            {r.updated_by_name ? ` by ${r.updated_by_name}` : ""}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
  ]

  const header = (
    <>
      <PageHeader
        title="Pricing"
        description="Exchange rates are set by hand and never synced, so you control what every conversion costs."
        actions={
          <Button onClick={() => setDialog({ rate: null })}>
            <Plus /> Add currency
          </Button>
        }
      />
      <SubNav items={PRICING_SUBNAV} />
    </>
  )

  if (!rates) {
    return (
      <div className="space-y-6">
        {header}
        {error ? (
          <Notice tone="danger" title="Couldn't load rates">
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
        )}
      </div>
    )
  }

  const atSync = syncPrompt?.uses.filter((u) => u.applies === "at_sync") ?? []

  return (
    <div className="space-y-6">
      {header}

      {missing.map((m) => {
        const live = m.used_by.some((u) => u.enabled)
        return (
          <Notice
            key={m.currency}
            tone={live ? "danger" : "warning"}
            title={`${m.currency} has no rate`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                Used by{" "}
                {m.used_by
                  .map((u) => `${u.label}${u.enabled ? "" : " (off)"}`)
                  .join(", ")}
                .{" "}
                {live
                  ? "Those items can't be priced, synced or deposited until a rate is set."
                  : "Nothing switched on needs it yet."}
              </span>
              <Button
                size="sm"
                onClick={() => setDialog({ rate: null, currency: m.currency })}
              >
                <Plus /> Add {m.currency} rate
              </Button>
            </div>
          </Notice>
        )
      })}

      {syncPrompt && atSync.length > 0 && (
        <Notice
          tone="info"
          title={`Some ${syncPrompt.currency} prices change at the next sync`}
        >
          <p>
            These suppliers store their costs in USD when their catalogue syncs,
            so they keep the old rate until then. Data, eSIM and deposits use
            the new rate already.
          </p>
          <ul className="mt-2 space-y-1.5">
            {atSync.map((u) => {
              const state = syncing[keyOfUse(u)]
              return (
                <li key={keyOfUse(u)} className="flex items-center gap-3">
                  <span className="font-medium">{u.label}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={Boolean(state)}
                    onClick={() => sync(u)}
                  >
                    {state === "busy" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <RefreshCw />
                    )}
                    {state === "done" ? "Sync queued" : "Sync now"}
                  </Button>
                  {u.kind === "boosting" && u.panel_id && (
                    <Link
                      to={`/boosting/panels/${u.panel_id}`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Open panel
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            onClick={() => setSyncPrompt(null)}
            className="mt-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </Notice>
      )}

      <Notice title="How the spread works">
        The spread always favours the house. A supplier cost in this currency
        counts as a little more in USD, and a deposit in it credits a little
        less. Data and eSIM quotes and Bachs deposits use a new rate at once;
        boosting panels and 5SIM pick it up at their next catalogue sync. Limits
        and fees for deposits are in{" "}
        <Link
          to="/settings/payments"
          className="font-medium text-primary hover:underline"
        >
          payment settings
        </Link>
        .
      </Notice>

      <DataTable
        rows={rates}
        columns={columns}
        getKey={(r) => r.currency}
        initialSort={{ id: "currency", dir: "asc" }}
        minWidth={900}
        caption="FX rates"
        empty={{
          title: "No rates yet",
          description: "Every cost and deposit is in USD until you add one.",
        }}
        actions={(r) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${r.currency}`}
            onClick={() => setDialog({ rate: r })}
          >
            <Pencil />
          </Button>
        )}
      />

      <RateDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        rate={dialog?.rate ?? null}
        presetCurrency={dialog?.currency}
        existing={rates.map((r) => r.currency)}
        onSaved={(saved, created) => {
          setVersion((v) => v + 1)
          toast.success(
            created
              ? `${saved.currency} rate added`
              : `${saved.currency} rate saved`,
            `1 USD = ${unitsText(Number(saved.units_per_usd))} ${saved.currency}, ${Number(saved.spread_pct)}% spread.`
          )
          setSyncing({})
          setSyncPrompt({ currency: saved.currency, uses: saved.used_by })
        }}
      />
    </div>
  )
}

/* --------------------------------- Dialog ---------------------------------- */

type RateErrors = Partial<Record<"currency" | "rate" | "spread", string>>

function RateDialog({
  open,
  onOpenChange,
  rate,
  presetCurrency,
  existing,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  rate: FxRate | null
  presetCurrency?: string
  existing: string[]
  onSaved: (rate: FxRate, created: boolean) => void
}) {
  const confirm = useConfirm()
  const editing = rate !== null
  const [currency, setCurrency] = React.useState("")
  const [units, setUnits] = React.useState("")
  const [spread, setSpread] = React.useState("")
  const [errors, setErrors] = React.useState<RateErrors>({})
  const [saving, setSaving] = React.useState(false)

  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setCurrency(rate?.currency ?? presetCurrency ?? "")
      setUnits(rate ? String(Number(rate.units_per_usd)) : "")
      setSpread(rate ? String(Number(rate.spread_pct)) : "2")
      setErrors({})
      setSaving(false)
    }
  }

  const code = currency.trim().toUpperCase()
  const stored = toUsdPerUnit(units)
  const readsBack = stored ? 1 / Number(stored) : null
  const spreadN = Number(spread)
  const spreadOk = /^\d{1,3}(\.\d{1,3})?$/.test(spread.trim()) && spreadN <= 100
  const unitsN = Number(units.replace(/,/g, ""))

  const save = async () => {
    const found: RateErrors = {}
    if (!editing) {
      if (!/^[A-Z]{3}$/.test(code))
        found.currency = "Use the 3-letter code, e.g. NGN."
      else if (code === "USD")
        found.currency = "USD is the base currency and has no rate."
      else if (existing.includes(code))
        found.currency = `${code} already has a rate. Edit it in the list.`
    }
    if (!stored)
      found.rate =
        "Enter how many units one US dollar buys, more than 0 and under 100,000,000."
    if (!spreadOk) found.spread = "Enter 0 to 100, up to 3 decimals."
    setErrors(found)
    if (Object.keys(found).length) return

    if (editing && rate) {
      const before = Number(rate.units_per_usd)
      const move = Math.abs(readsBack! - before) / before
      if (move > BIG_MOVE) {
        const ok = await confirm({
          title: `Change ${code} by ${Math.round(move * 100)}%?`,
          description: `1 USD goes from ${unitsText(before)} to ${unitsText(readsBack!)} ${code}. Data and eSIM prices and ${code} deposits change straight away. Check it isn't a typo.`,
          confirmLabel: "Save the new rate",
          tone: "warning",
        })
        if (!ok) return
      }
    }

    setSaving(true)
    try {
      const saved = await saveFxRate({
        currency: code,
        usd_per_unit: stored!,
        spread_pct: spread.trim(),
      })
      onSaved(saved, !editing)
      onOpenChange(false)
    } catch (err) {
      const fields = fieldErrors(err, {
        currency: "currency",
        usd_per_unit: "rate",
        spread_pct: "spread",
      } as const)
      setErrors(fields ?? { rate: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  const label = code || "units"
  const example =
    stored && spreadOk
      ? {
          cost: 1000 * Number(stored) * (1 + spreadN / 100),
          credit: (1000 * Number(stored)) / (1 + spreadN / 100),
        }
      : null

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${rate.currency} rate` : "Add currency"}
      description="Set by hand. Every change is written to the audit log."
      size="sm"
      locked={saving}
      footer={
        <>
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            Save rate
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Field
          label="Currency code"
          error={errors.currency}
          hint={editing ? undefined : "Three letters (ISO 4217)."}
        >
          <Input
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value.toUpperCase())
              setErrors((x) => ({ ...x, currency: undefined }))
            }}
            disabled={editing}
            maxLength={3}
            placeholder="NGN"
            aria-invalid={Boolean(errors.currency)}
            autoFocus={!editing && !presetCurrency}
          />
        </Field>
        <Field label={`${label} per 1 USD`} error={errors.rate}>
          <Input
            inputMode="decimal"
            value={units}
            onChange={(e) => {
              setUnits(e.target.value)
              setErrors((x) => ({ ...x, rate: undefined }))
            }}
            placeholder="e.g. 1500"
            aria-invalid={Boolean(errors.rate)}
            autoFocus={editing || Boolean(presetCurrency)}
          />
        </Field>
        {stored && readsBack !== null && (
          <p className="-mt-2 text-xs text-muted-foreground">
            Stored as 1 {label} = ${stored}
            {Math.abs(readsBack - unitsN) > 1e-6 ? (
              <>
                , which reads back as{" "}
                <span className="font-medium text-foreground">
                  1 USD = {unitsText(readsBack)} {label}
                </span>{" "}
                (rates are kept to 8 decimals).
              </>
            ) : (
              "."
            )}
          </p>
        )}
        <Field label="Spread (%)" error={errors.spread}>
          <Input
            inputMode="decimal"
            value={spread}
            onChange={(e) => {
              setSpread(e.target.value)
              setErrors((x) => ({ ...x, spread: undefined }))
            }}
            aria-invalid={Boolean(errors.spread)}
          />
        </Field>
        {spreadOk && spreadN > SPREAD_WARN && (
          <p className="-mt-2 text-xs font-medium text-warning">
            Over {SPREAD_WARN}% is unusually high. Customers pay noticeably
            more, and deposits credit noticeably less.
          </p>
        )}
        {example && (
          <div className="space-y-1 rounded-lg border p-3 text-sm">
            <p className="text-xs text-muted-foreground">
              With this rate and spread:
            </p>
            <p>
              A 1,000 {label} supplier cost counts as{" "}
              <span className="font-medium tabular-nums">
                ${example.cost.toFixed(4)}
              </span>
            </p>
            <p>
              A 1,000 {label} deposit credits{" "}
              <span className="font-medium tabular-nums">
                ${example.credit.toFixed(4)}
              </span>
            </p>
          </div>
        )}
        {editing && rate.updated_at && (
          <p className="text-xs text-muted-foreground">
            Last changed {timeAgo(rate.updated_at)}
            {rate.updated_by_name ? ` by ${rate.updated_by_name}` : ""}.
          </p>
        )}
      </div>
    </Modal>
  )
}
