import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, RotateCcw, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  Select,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  listFxRates,
  markupKey,
  previewPrice,
  type FxRate,
  type Markup,
  type MarkupType,
  type Tier,
} from "@/lib/api/pricing"
import {
  getSettingsGroup,
  updateSettingsGroup,
  type Setting,
  type SettingValue,
} from "@/lib/api/settings"
import { TIERS, VERTICALS } from "@/data/common"
import { fullDateTime, timeAgo, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import {
  PRICING_SUBNAV,
  costText,
  costToUsd,
  isDecimal,
  markupText,
} from "./shared"

const GROUP = "pricing"
const MIN_PCT = "pricing.min_margin_pct"
const MIN_FLAT = "pricing.min_margin_flat"
const TTL = "pricing.quote_ttl_seconds"

const MARKUP_KEYS = VERTICALS.flatMap((v) =>
  TIERS.map((t) => markupKey(v.key, t.key as Tier))
)

/** Every editable value as text, keyed by full setting key. Markups are {type, value}. */
type Draft = Record<string, Markup | string>

const asMarkup = (v: SettingValue): Markup => {
  const m = (v ?? {}) as { type?: string; value?: unknown }
  return {
    type: m.type === "flat" ? "flat" : "percent",
    value: m.value === undefined || m.value === null ? "" : String(m.value),
  }
}

function toDraft(byKey: Map<string, Setting>, from: "value" | "default") {
  const draft: Draft = {}
  for (const key of MARKUP_KEYS) {
    const s = byKey.get(key)
    if (s) draft[key] = asMarkup(s[from])
  }
  for (const key of [MIN_PCT, MIN_FLAT, TTL]) {
    const s = byKey.get(key)
    if (s) draft[key] = s[from] === null ? "" : String(s[from])
  }
  return draft
}

const same = (
  a: Markup | string | undefined,
  b: Markup | string | undefined
) =>
  typeof a === "object" && typeof b === "object"
    ? a.type === b.type && a.value.trim() === b.value.trim()
    : String(a ?? "").trim() === String(b ?? "").trim()

/** "Changed 2 hours ago by mubarak" or "Never changed". */
function changedText(s: Setting | undefined): string {
  if (!s?.updated_at) return "Never changed"
  return `Changed ${timeAgo(s.updated_at)}${s.updated_by_name ? ` by ${s.updated_by_name}` : ""}`
}

/** Puts 422 messages ("markup_numbers_end_user.value": [...]) under their setting. */
function errorsByKey(err: ApiError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, messages] of Object.entries(err.errors)) {
    const [name] = path.split(".")
    const key = `${GROUP}.${name}`
    if (!out[key]) out[key] = messages[0]
  }
  return out
}

export function MarkupsPage() {
  usePageTitle("Tier markups")
  const toast = useToast()
  const confirm = useConfirm()

  const [settings, setSettings] = React.useState<Setting[] | null>(null)
  const [loadError, setLoadError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [draft, setDraft] = React.useState<Draft>({})
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const [rates, setRates] = React.useState<FxRate[]>([])
  const [sampleCost, setSampleCost] = React.useState("10")
  const [sampleCurrency, setSampleCurrency] = React.useState("USD")

  const byKey = React.useMemo(
    () => new Map((settings ?? []).map((s) => [s.key, s])),
    [settings]
  )
  const base = React.useMemo(() => toDraft(byKey, "value"), [byKey])
  const defaults = React.useMemo(() => toDraft(byKey, "default"), [byKey])

  const load = React.useCallback((list: Setting[]) => {
    setSettings(list)
    setDraft(toDraft(new Map(list.map((s) => [s.key, s])), "value"))
    setErrors({})
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup(GROUP, ctrl.signal)
      .then((list) => {
        load(list)
        setLoadError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setLoadError(err))
    listFxRates(ctrl.signal)
      .then((r) => setRates(r.rates))
      .catch(() => {})
    return () => ctrl.abort()
  }, [version, load])

  const dirtyKeys = Object.keys(base).filter((k) => !same(base[k], draft[k]))
  const dirty = dirtyKeys.length > 0

  const setValue = (key: string, value: Markup | string) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [key]: "" }))
  }

  /* ------------------------------- Preview ------------------------------- */

  const sampleRate = rates.find((r) => r.currency === sampleCurrency)
  const sampleAmount = Number(sampleCost)
  const costUsd =
    !Number.isFinite(sampleAmount) || sampleAmount <= 0
      ? null
      : sampleCurrency === "USD"
        ? sampleAmount
        : sampleRate
          ? costToUsd(sampleAmount, sampleRate)
          : null
  const minPct = Number(draft[MIN_PCT])
  const minFlat = Number(draft[MIN_FLAT])

  const preview = (m: Markup) =>
    costUsd === null || m.value.trim() === ""
      ? null
      : previewPrice(
          costUsd,
          { type: m.type, value: Number(m.value) },
          minPct,
          minFlat
        )

  /* -------------------------------- Save --------------------------------- */

  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {}
    for (const key of MARKUP_KEYS) {
      const m = draft[key] as Markup | undefined
      if (m && !isDecimal(m.value))
        found[key] = "Enter 0 or more, up to 4 decimals."
    }
    for (const key of [MIN_PCT, MIN_FLAT]) {
      const v = String(draft[key] ?? "")
      if (!isDecimal(v) || Number(v) > 1000)
        found[key] = "Enter 0 to 1000, up to 4 decimals."
    }
    const ttl = String(draft[TTL] ?? "").trim()
    if (!/^\d+$/.test(ttl) || Number(ttl) < 30 || Number(ttl) > 3600)
      found[TTL] = "Enter a whole number of seconds from 30 to 3600."
    return found
  }

  const save = async () => {
    const found = validate()
    setErrors(found)
    if (Object.keys(found).length) {
      toast.error(
        "Fix the highlighted fields",
        "Some values are invalid, so nothing was saved."
      )
      return
    }
    const payload: Record<string, SettingValue> = {}
    for (const key of dirtyKeys) {
      const name = byKey.get(key)!.name
      const v = draft[key]
      if (typeof v === "object")
        payload[name] = { type: v.type, value: v.value.trim() }
      else payload[name] = key === TTL ? Number(v) : v.trim()
    }
    setSaving(true)
    try {
      const { settings: next, changed } = await updateSettingsGroup(
        GROUP,
        payload
      )
      load(next)
      toast.success(
        "Pricing saved",
        changed.length
          ? `${changed.length} value${changed.length > 1 ? "s" : ""} updated. New quotes use them right away; open quotes keep their price until they expire.`
          : "The values were the same as before, so nothing changed."
      )
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_FAILED") {
        setErrors(errorsByKey(err))
        toast.error(
          "Fix the highlighted fields",
          "The server rejected some values, so nothing was saved."
        )
      } else {
        toast.error("Couldn't save pricing", errorMessage(err))
      }
    } finally {
      setSaving(false)
    }
  }

  const discard = async () => {
    const ok = await confirm({
      title: "Discard unsaved changes?",
      description: "Every value goes back to its last saved value.",
      confirmLabel: "Discard changes",
      tone: "warning",
    })
    if (!ok) return
    setDraft(base)
    setErrors({})
  }

  const resetMarkups = () => {
    setDraft((d) => {
      const next = { ...d }
      for (const key of MARKUP_KEYS)
        if (defaults[key]) next[key] = defaults[key]
      return next
    })
    toast.info(
      "Markups set back to their defaults",
      "Nothing is saved until you press Save changes."
    )
  }

  /* -------------------------------- Render ------------------------------- */

  if (!settings) {
    return (
      <div className="space-y-6">
        <PageHeader title="Pricing" />
        <SubNav items={PRICING_SUBNAV} />
        {loadError ? (
          <Notice tone="danger" title="Couldn't load pricing">
            {errorMessage(loadError)}{" "}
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

  const allPlaceholder = MARKUP_KEYS.every((k) => byKey.get(k)?.is_default)
  const markupsAtDefault = MARKUP_KEYS.every((k) => same(draft[k], defaults[k]))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="Selling price is the supplier's cost in USD plus a markup, set per service and customer tier."
        meta={
          dirty ? (
            <Badge tone="warning" dot>
              {dirtyKeys.length} unsaved change{dirtyKeys.length > 1 ? "s" : ""}
            </Badge>
          ) : (
            <Badge tone="success" dot>
              All changes saved
            </Badge>
          )
        }
        actions={
          <>
            <Button
              variant="outline"
              disabled={!dirty || saving}
              onClick={discard}
            >
              <RotateCcw /> Discard
            </Button>
            <Button disabled={!dirty || saving} onClick={save}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Save changes
            </Button>
          </>
        }
      />
      <SubNav items={PRICING_SUBNAV} />

      {allPlaceholder && (
        <Notice tone="warning" title="These markups are placeholders">
          Every markup is still the starting default (
          {TIERS.map((t, i) => {
            const m = defaults[markupKey("numbers", t.key as Tier)] as
              Markup | undefined
            return (
              <React.Fragment key={t.key}>
                {i > 0 && ", "}
                {t.label} {m ? markupText(m.type, m.value) : "?"}
              </React.Fragment>
            )
          })}
          ). Set real ones before taking orders.
        </Notice>
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title="Markup by tier"
          description="Percent adds a share of the cost; flat adds a fixed USD amount. A service override takes priority over its tier markup."
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={markupsAtDefault || saving}
              onClick={resetMarkups}
            >
              <RotateCcw /> Reset to defaults
            </Button>
          }
        />
        <div className="flex flex-wrap items-center gap-2 border-y bg-muted/30 px-5 py-2.5 text-[13px] text-muted-foreground">
          <span>Preview with a supplier cost of</span>
          <Input
            inputMode="decimal"
            value={sampleCost}
            onChange={(e) => setSampleCost(e.target.value)}
            aria-label="Sample supplier cost"
            className="h-8 w-24 text-right"
          />
          <Select
            aria-label="Sample cost currency"
            value={sampleCurrency}
            onChange={(e) => setSampleCurrency(e.target.value)}
            className="h-8 w-24"
          >
            <option value="USD">USD</option>
            {rates.map((r) => (
              <option key={r.currency} value={r.currency}>
                {r.currency}
              </option>
            ))}
          </Select>
          {sampleCurrency !== "USD" && costUsd !== null && sampleRate && (
            <span>
              = {costText(costUsd)} at the {sampleCurrency} rate with its{" "}
              {Number(sampleRate.spread_pct)}% spread
            </span>
          )}
          <span className="ml-auto text-xs">
            Unsaved values included. Overrides are not.
          </span>
        </div>
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-2.5 text-left font-medium">
                  Service
                </th>
                {TIERS.map((t) => (
                  <th
                    key={t.key}
                    scope="col"
                    className="px-3 py-2.5 text-left font-medium"
                  >
                    {t.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {VERTICALS.map((v) => (
                <tr key={v.key}>
                  <th scope="row" className="px-5 py-3 text-left font-medium">
                    {v.label}
                  </th>
                  {TIERS.map((t) => {
                    const key = markupKey(v.key, t.key as Tier)
                    const cell = draft[key] as Markup | undefined
                    if (!cell) return <td key={t.key} className="px-3 py-3" />
                    const setting = byKey.get(key)
                    const def = defaults[key] as Markup | undefined
                    const err = errors[key]
                    const result = preview(cell)
                    const changed = !same(base[key], cell)
                    return (
                      <td
                        key={t.key}
                        className="px-3 py-3 align-top"
                        title={`Default ${def ? markupText(def.type, def.value) : "?"}. ${changedText(setting)}.`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Select
                            aria-label={`${v.label} ${t.label} markup type`}
                            value={cell.type}
                            onChange={(e) =>
                              setValue(key, {
                                ...cell,
                                type: e.target.value as MarkupType,
                              })
                            }
                            className="h-9 w-[4.5rem] pr-7 pl-2"
                          >
                            <option value="percent">%</option>
                            <option value="flat">$</option>
                          </Select>
                          <Input
                            inputMode="decimal"
                            aria-label={`${v.label} ${t.label} markup value`}
                            aria-invalid={Boolean(err)}
                            value={cell.value}
                            onChange={(e) =>
                              setValue(key, { ...cell, value: e.target.value })
                            }
                            className={cn(
                              "h-9 w-20 text-right",
                              changed && "border-warning"
                            )}
                          />
                        </div>
                        <p
                          className={cn(
                            "mt-1 text-[11px]",
                            err ? "text-destructive" : "text-muted-foreground"
                          )}
                        >
                          {err
                            ? err
                            : Number(cell.value) === 0 && isDecimal(cell.value)
                              ? "Only the minimum margin applies"
                              : result && costUsd !== null
                                ? `${costText(costUsd)} → ${usd(result.price)}${result.minApplied ? " (minimum)" : ""}`
                                : "—"}
                        </p>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          Hover a cell for its default and when it last changed. Per-service
          exceptions live under{" "}
          <Link
            to="/pricing/overrides"
            className="font-medium text-primary hover:underline"
          >
            Service overrides
          </Link>
          .
        </p>
      </Card>

      <Card>
        <CardHeader
          title="Minimum margin and quotes"
          description="A sale is never priced below cost plus the larger of the two minimums, so a stale FX rate or a low markup can't make it lose money."
        />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
          <MarginField
            label="Minimum margin (% of cost)"
            settingKey={MIN_PCT}
            unit="%"
            setting={byKey.get(MIN_PCT)}
            value={String(draft[MIN_PCT] ?? "")}
            def={String(defaults[MIN_PCT] ?? "")}
            error={errors[MIN_PCT]}
            onChange={(v) => setValue(MIN_PCT, v)}
          />
          <MarginField
            label="Minimum margin (flat, USD)"
            settingKey={MIN_FLAT}
            unit="USD"
            setting={byKey.get(MIN_FLAT)}
            value={String(draft[MIN_FLAT] ?? "")}
            def={String(defaults[MIN_FLAT] ?? "")}
            error={errors[MIN_FLAT]}
            onChange={(v) => setValue(MIN_FLAT, v)}
          />
          <MarginField
            label="Quote lifetime (seconds)"
            settingKey={TTL}
            unit="seconds"
            setting={byKey.get(TTL)}
            value={String(draft[TTL] ?? "")}
            def={String(defaults[TTL] ?? "")}
            error={errors[TTL]}
            numeric
            onChange={(v) => setValue(TTL, v)}
            extra="How long a shown price holds. Purchases always re-price on the server."
          />
        </div>
      </Card>
    </div>
  )
}

function MarginField({
  label,
  settingKey,
  unit,
  setting,
  value,
  def,
  error,
  numeric,
  extra,
  onChange,
}: {
  label: string
  settingKey: string
  unit: string
  setting: Setting | undefined
  value: string
  def: string
  error?: string
  numeric?: boolean
  extra?: string
  onChange: (value: string) => void
}) {
  const atDefault = value.trim() === def.trim()
  return (
    <div className="space-y-1.5">
      <Field
        label={label}
        error={error}
        hint={`${extra ? `${extra} ` : ""}Default ${def} ${unit}. ${changedText(setting)}.`}
      >
        <Input
          id={settingKey}
          inputMode={numeric ? "numeric" : "decimal"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
        />
      </Field>
      {!atDefault && (
        <button
          type="button"
          onClick={() => onChange(def)}
          className="text-xs font-medium text-primary hover:underline"
          title={
            setting?.updated_at ? fullDateTime(setting.updated_at) : undefined
          }
        >
          Reset to default
        </button>
      )}
    </div>
  )
}
