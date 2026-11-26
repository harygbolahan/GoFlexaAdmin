import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, Pencil, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  Field,
  Input,
  Segmented,
  Select,
} from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage, fieldErrors } from "@/lib/api/client"
import { resetDisplayCurrency } from "@/lib/api/display-currency"
import { getSettingsGroup, updateSettingsGroup } from "@/lib/api/settings"
import {
  BACHS_FX_CURRENCIES,
  FIVESIM_SLUG,
  listFxRates,
  saveFxRate,
  syncFxRates,
  syncSmmPanel,
  toUsdPerUnit,
  type CurrencyUse,
  type FxRate,
  type FxSource,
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
  const [syncingRates, setSyncingRates] = React.useState(false)

  const syncRates = async () => {
    setSyncingRates(true)
    try {
      const r = await syncFxRates()
      setRates(r.rates)
      setMissing(r.missing)
      const failed = r.rates.filter(
        (x) => x.source !== "manual" && x.sync_error
      )
      if (failed.length)
        toast.error(
          "Some rates did not sync",
          failed.map((x) => x.currency).join(", ")
        )
      else toast.success("Rates synced", "Automatic rates are up to date.")
    } catch (err) {
      toast.error("Could not sync the rates", errorMessage(err))
    } finally {
      setSyncingRates(false)
    }
  }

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
      id: "source",
      header: "Source",
      sortValue: (r) => r.source,
      cell: (r) =>
        r.source === "manual" ? (
          <span className="text-muted-foreground">Manual</span>
        ) : (
          <div className="space-y-0.5">
            <Badge tone={r.sync_error ? "danger" : "brand"}>
              {r.source === "bachs" ? "Bachs · hourly" : "Market · daily"}
            </Badge>
            <p
              className="text-xs whitespace-nowrap text-muted-foreground"
              title={r.synced_at ? fullDateTime(r.synced_at) : undefined}
            >
              {r.sync_error
                ? "Last sync failed"
                : r.synced_at
                  ? `Synced ${timeAgo(r.synced_at)}`
                  : "Not synced yet"}
            </p>
          </div>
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
        description="Exchange rates are set by hand, or follow Bachs (NGN) or a daily market feed automatically. The spread is always yours."
        actions={
          <>
            {rates?.some((r) => r.source !== "manual") && (
              <Button
                variant="outline"
                disabled={syncingRates}
                onClick={syncRates}
              >
                {syncingRates ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RefreshCw />
                )}
                Sync now
              </Button>
            )}
            <Button onClick={() => setDialog({ rate: null })}>
              <Plus /> Add currency
            </Button>
          </>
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

      {rates
        .filter((r) => r.source !== "manual" && r.sync_error)
        .map((r) => (
          <Notice
            key={`sync-${r.currency}`}
            tone="danger"
            title={`${r.currency} did not sync from ${r.source === "bachs" ? "Bachs" : "the market feed"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {r.sync_error} It still uses 1 USD ={" "}
                {unitsText(Number(r.units_per_usd))} {r.currency}.
              </span>
              <Button size="sm" onClick={() => setDialog({ rate: r })}>
                <Pencil /> Check {r.currency}
              </Button>
            </div>
          </Notice>
        ))}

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

      <DisplayCurrencyCard currencies={rates.map((r) => r.currency)} />

      <DataTable
        rows={rates}
        columns={columns}
        getKey={(r) => r.currency}
        initialSort={{ id: "currency", dir: "asc" }}
        minWidth={1020}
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

/** pricing.admin_display_currency: the currency shown beside USD in this panel. */
function DisplayCurrencyCard({ currencies }: { currencies: string[] }) {
  const toast = useToast()
  const [saved, setSaved] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup("pricing", ctrl.signal)
      .then((settings) =>
        setSaved(
          String(
            settings.find((x) => x.key === "pricing.admin_display_currency")
              ?.value ?? "NGN"
          )
        )
      )
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  if (saved === null) return null

  const options = Array.from(new Set(["USD", saved, ...currencies])).sort()

  const change = async (code: string) => {
    setSaving(true)
    try {
      await updateSettingsGroup("pricing", { admin_display_currency: code })
      setSaved(code)
      resetDisplayCurrency()
      toast.success(
        "Display currency saved",
        code === "USD"
          ? "This panel shows USD only."
          : `This panel shows approximate ${code} beside USD amounts.`
      )
    } catch (err) {
      toast.error("Could not save", errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <div className="max-w-xl min-w-0">
        <p className="text-sm font-medium">Show amounts in this panel in</p>
        <p className="text-xs text-muted-foreground">
          An approximate value beside every USD figure for you and other admins,
          at the market rate (no spread). Customers are not affected. The
          currency needs a rate below; USD turns it off.
        </p>
      </div>
      <Select
        aria-label="Display currency"
        value={saved}
        disabled={saving}
        onChange={(e) => change(e.target.value)}
        className="w-32"
      >
        {options.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Select>
    </Card>
  )
}

/* --------------------------------- Dialog ---------------------------------- */

type RateErrors = Partial<
  Record<"currency" | "rate" | "spread" | "limit", string>
>

const MOVE_LIMIT = "pricing.fx_auto_max_change_pct"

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
  const [source, setSource] = React.useState<FxSource>("manual")
  /** pricing.fx_auto_max_change_pct as loaded, and as typed. */
  const [limit, setLimit] = React.useState<{
    saved: string
    draft: string
  } | null>(null)

  React.useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    getSettingsGroup("pricing", ctrl.signal)
      .then((settings) => {
        const value = String(
          settings.find((x) => x.key === MOVE_LIMIT)?.value ?? "10"
        )
        setLimit({ saved: value, draft: String(Number(value)) })
      })
      .catch(() => !ctrl.signal.aborted && setLimit(null))
    return () => ctrl.abort()
  }, [open])
  const [errors, setErrors] = React.useState<RateErrors>({})
  const [saving, setSaving] = React.useState(false)

  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      const startCode = rate?.currency ?? presetCurrency ?? ""
      setCurrency(startCode)
      setUnits(rate ? String(Number(rate.units_per_usd)) : "")
      setSpread(rate ? String(Number(rate.spread_pct)) : "2")
      setSource(
        rate?.source ??
          (BACHS_FX_CURRENCIES.includes(startCode) ? "bachs" : "market")
      )
      setErrors({})
      setSaving(false)
    }
  }

  const code = currency.trim().toUpperCase()
  const canFollowBachs = BACHS_FX_CURRENCIES.includes(code)
  /** Bachs only quotes NGN; any other code typed after choosing it follows the market. */
  const effectiveSource: FxSource =
    source === "bachs" && !canFollowBachs ? "market" : source
  const auto = effectiveSource !== "manual"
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
    if (!auto && !stored)
      found.rate =
        "Enter how many units one US dollar buys, more than 0 and under 100,000,000."
    if (!spreadOk) found.spread = "Enter 0 to 100, up to 3 decimals."
    const limitText = limit?.draft.trim() ?? ""
    const limitChanged =
      auto && limit !== null && Number(limitText) !== Number(limit.saved)
    if (
      limitChanged &&
      !(/^\d{1,3}(\.\d{1,2})?$/.test(limitText) && Number(limitText) <= 100)
    )
      found.limit = "Enter 0 to 100 (0 = no limit)."
    setErrors(found)
    if (Object.keys(found).length) return

    if (editing && rate && !auto) {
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
      if (limitChanged)
        await updateSettingsGroup("pricing", {
          fx_auto_max_change_pct: limitText,
        })
      const saved = await saveFxRate(
        auto
          ? {
              currency: code,
              spread_pct: spread.trim(),
              source: effectiveSource,
            }
          : {
              currency: code,
              usd_per_unit: stored!,
              spread_pct: spread.trim(),
              source: "manual",
            }
      )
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
    !auto && stored && spreadOk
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
      description={
        auto
          ? `Read from ${effectiveSource === "bachs" ? "Bachs" : "the market feed"} when you save, then every hour. Every change is written to the audit log.`
          : "Set by hand. Every change is written to the audit log."
      }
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
        <Field label="Rate source">
          <div>
            <Segmented
              label="Rate source"
              value={effectiveSource}
              onChange={(v) => {
                setSource(v)
                setErrors((x) => ({ ...x, rate: undefined }))
              }}
              options={[
                ...(canFollowBachs
                  ? [{ value: "bachs" as const, label: "Follow Bachs" }]
                  : []),
                { value: "market", label: "Market feed" },
                { value: "manual", label: "Set by hand" },
              ]}
            />
          </div>
        </Field>
        {auto ? (
          <>
            <div className="space-y-1 rounded-lg border p-3 text-sm">
              {effectiveSource === "bachs" ? (
                <p>
                  The rate is the midpoint of the Bachs buy and sell quotes for{" "}
                  {code}, refreshed every hour.
                </p>
              ) : (
                <p>
                  The mid-market rate for {code || "this currency"} from a
                  public feed (open.er-api.com, updated once a day), checked
                  every hour. It has no margin built in, so set a spread that
                  covers your payment provider&apos;s conversion.
                </p>
              )}
              {errors.rate && (
                <p className="text-xs font-medium text-destructive">
                  {errors.rate}
                </p>
              )}
              {editing && rate.source === effectiveSource && rate.synced_at && (
                <p className="text-xs text-muted-foreground">
                  Now 1 USD = {unitsText(Number(rate.units_per_usd))} {code},
                  synced {timeAgo(rate.synced_at)}.
                </p>
              )}
            </div>
            <Field
              label="Hold a sync that moves more than (%)"
              error={errors.limit}
              hint="Bigger moves are not applied until you check them. 0 = no limit. Applies to every automatic rate."
            >
              <Input
                inputMode="decimal"
                value={limit?.draft ?? ""}
                disabled={limit === null}
                placeholder={limit === null ? "Loading…" : undefined}
                onChange={(e) => {
                  const draft = e.target.value
                  setLimit((l) => (l ? { ...l, draft } : l))
                  setErrors((x) => ({ ...x, limit: undefined }))
                }}
                aria-invalid={Boolean(errors.limit)}
              />
            </Field>
          </>
        ) : (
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
        )}
        {!auto && stored && readsBack !== null && (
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
