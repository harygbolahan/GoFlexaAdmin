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
} from "@/lib/api/pricing"
import {
  getSettingsGroup,
  updateSettingsGroup,
  type Setting,
  type SettingValue,
} from "@/lib/api/settings"
import { VERTICALS } from "@/data/common"
import { useLevels } from "@/lib/api/config"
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
const API_PCT = "pricing.api_discount_pct"
const API_MODE = "pricing.api_discount_mode"

/** Rows of the markup table: one per service, plus long-term number rentals right after numbers. */
const ROWS: { key: string; label: string }[] = VERTICALS.flatMap((v) =>
  v.key === "numbers"
    ? [
        { key: markupKey(v.key), label: v.label },
        { key: "pricing.markup_numbers_rental", label: "Foreign numbers: long-term rentals" },
      ]
    : [{ key: markupKey(v.key), label: v.label }]
)

const MARKUP_KEYS = ROWS.map((r) => r.key)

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
  for (const key of [MIN_PCT, MIN_FLAT, TTL, API_PCT, API_MODE]) {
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

/** Puts 422 messages ("markup_numbers.value": [...]) under their setting. */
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
  usePageTitle("Markups")
  const levels = useLevels()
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

  const preview = (m: Markup, discountPct = 0) =>
    costUsd === null || m.value.trim() === ""
      ? null
      : previewPrice(
          costUsd,
          { type: m.type, value: Number(m.value) },
          minPct,
          minFlat,
          discountPct
        )

  /** The lowest and the highest level, so the table shows the range customers pay. */
  const previewLevels =
    levels.length > 1 ? [levels[0], levels[levels.length - 1]] : levels.slice(0, 1)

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
    const apiPct = String(draft[API_PCT] ?? "")
    if (byKey.has(API_PCT) && (!isDecimal(apiPct) || Number(apiPct) > 90))
      found[API_PCT] = "Enter 0 to 90, up to 4 decimals."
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
        description="The selling price is the supplier's cost in USD plus a markup. A customer's level discount then comes off that price."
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
          {(defaults[markupKey("numbers")] as Markup | undefined)
            ? markupText(
                (defaults[markupKey("numbers")] as Markup).type,
                (defaults[markupKey("numbers")] as Markup).value
              )
            : "?"}
          ). Set real ones before taking orders.
        </Notice>
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title="Markup by service"
          description="Percent adds a share of the cost; flat adds a fixed USD amount. A per-service override takes priority over this markup. Level discounts are set in Settings → Levels."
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
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-2.5 text-left font-medium">
                  Service
                </th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Markup
                </th>
                {previewLevels.map((l) => (
                  <th
                    key={l.key}
                    scope="col"
                    className="px-3 py-2.5 text-left font-medium"
                  >
                    Price at {l.name}
                    {Number(l.discount_pct) > 0 && ` (${Number(l.discount_pct)}% off)`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {ROWS.map((v) => {
                const key = v.key
                const cell = draft[key] as Markup | undefined
                if (!cell)
                  return (
                    <tr key={v.key}>
                      <th scope="row" className="px-5 py-3 text-left font-medium">
                        {v.label}
                      </th>
                      <td className="px-3 py-3" colSpan={1 + previewLevels.length} />
                    </tr>
                  )
                const setting = byKey.get(key)
                const def = defaults[key] as Markup | undefined
                const err = errors[key]
                const changed = !same(base[key], cell)
                return (
                  <tr key={v.key}>
                    <th scope="row" className="px-5 py-3 text-left font-medium">
                      {v.label}
                    </th>
                    <td
                      className="px-3 py-3 align-top"
                      title={`Default ${def ? markupText(def.type, def.value) : "?"}. ${changedText(setting)}.`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Select
                          aria-label={`${v.label} markup type`}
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
                          aria-label={`${v.label} markup value`}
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
                      {err && (
                        <p className="mt-1 text-[11px] text-destructive">
                          {err}
                        </p>
                      )}
                    </td>
                    {previewLevels.map((l) => {
                      const result = preview(cell, Number(l.discount_pct))
                      return (
                        <td key={l.key} className="px-3 py-3 align-top">
                          <p className="text-[13px] tabular-nums">
                            {result && costUsd !== null
                              ? `${costText(costUsd)} → ${usd(result.price)}`
                              : "—"}
                          </p>
                          {result?.minApplied && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Held at the minimum margin
                            </p>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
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

      {byKey.has(API_PCT) && (
        <Card>
          <CardHeader
            title="API discount"
            description="An extra discount for customers with approved API access, on everything they buy (website and API). The minimum margin above still applies."
          />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <MarginField
              label="API discount (%)"
              settingKey={API_PCT}
              unit="%"
              setting={byKey.get(API_PCT)}
              value={String(draft[API_PCT] ?? "")}
              def={String(defaults[API_PCT] ?? "")}
              error={errors[API_PCT]}
              extra="0 turns it off."
              onChange={(v) => setValue(API_PCT, v)}
            />
            <Field
              label="With the level discount"
              hint={`Default ${defaults[API_MODE] === "stack" ? "add both" : "higher one wins"}. ${changedText(byKey.get(API_MODE))}.`}
            >
              <Select
                id={API_MODE}
                value={String(draft[API_MODE] ?? "higher")}
                onChange={(e) => setValue(API_MODE, e.target.value)}
              >
                <option value="higher">Higher one wins</option>
                <option value="stack">Add both</option>
              </Select>
            </Field>
          </div>
          <ApiDiscountExample
            apiPct={Number(draft[API_PCT])}
            mode={String(draft[API_MODE] ?? "higher")}
            levels={previewLevels}
          />
        </Card>
      )}
    </div>
  )
}

/** The combined discount: "higher" keeps the bigger one; "stack" applies both in turn. Mirrors the backend. */
function combinedDiscount(levelPct: number, apiPct: number, mode: string): number {
  if (!(apiPct > 0)) return levelPct
  return mode === "stack" ? levelPct + apiPct - (levelPct * apiPct) / 100 : Math.max(levelPct, apiPct)
}

const pct = (n: number) => `${Number(n.toFixed(2))}%`

/** One line per preview level: what an approved API user at that level gets off. */
function ApiDiscountExample({
  apiPct,
  mode,
  levels,
}: {
  apiPct: number
  mode: string
  levels: { key: string; name: string; discount_pct: string }[]
}) {
  if (!Number.isFinite(apiPct) || apiPct <= 0 || levels.length === 0) {
    return (
      <p className="border-t px-5 py-3 text-xs text-muted-foreground">
        Off: API users pay the same as everyone at their level.
      </p>
    )
  }
  return (
    <div className="space-y-1 border-t px-5 py-3 text-xs text-muted-foreground">
      {levels.map((l) => {
        const levelPct = Number(l.discount_pct)
        return (
          <p key={l.key}>
            API user at <span className="font-medium text-foreground">{l.name}</span> ({pct(levelPct)} level
            discount):{" "}
            <span className="font-medium text-foreground">
              {pct(combinedDiscount(levelPct, apiPct, mode))} off
            </span>
          </p>
        )
      })}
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
