import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, Percent, PlugZap, RotateCcw, Save } from "lucide-react"
import { OverrideCell } from "@/components/pricing/override-cell"
import {
  OverrideDialog,
  usePricingRules,
} from "@/components/pricing/override-dialog"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  Select,
  Switch,
} from "@/components/ui/kit"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import { ApiError, errorMessage } from "@/lib/api/client"
import { isOwner } from "@/lib/owner"
import {
  getAirtimeOverview,
  presetService,
  type AirtimeOverview,
} from "@/lib/api/catalog"
import {
  listAdminProviders,
  refreshProviderBalance,
  type AdminProvider,
} from "@/lib/api/providers"
import type { PickerService } from "@/lib/api/pricing"
import {
  getSettingsGroup,
  updateSettingsGroup,
  type Setting,
  type SettingValue,
} from "@/lib/api/settings"
import { money } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { SUBNAV } from "@/pages/data/data"

const REASONS: Record<string, string> = {
  disabled: "Airtime (or Data) is switched off below.",
  no_fx_rate: "There is no NGN rate yet. Add one in Pricing → FX rates.",
  no_provider: "The chosen airtime supplier doesn't exist.",
  provider_off: "The airtime supplier is switched off on the Suppliers page.",
  keys_missing: "The airtime supplier's API key or base URL is missing.",
  no_airtime_endpoint:
    "The airtime supplier has no airtime endpoint. Set one on the VTU endpoints tab.",
}

const SUPPLIERS = ["vicom", "msorg", "topupmate"] as const
const SUPPLIER_NAMES: Record<string, string> = {
  vicom: "Vicom",
  msorg: "MSORG",
  topupmate: "Topupmate",
}

/**
 * Airtime top-ups: sold through one data supplier, priced from the face
 * value with the Data markups or a per-network override.
 */
export function AirtimePage() {
  usePageTitle("Airtime")
  const toast = useToast()
  const rules = usePricingRules()
  const [data, setData] = React.useState<AirtimeOverview | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  const [overrideFor, setOverrideFor] = React.useState<PickerService | null>(
    null
  )

  const [enabled, setEnabled] = React.useState(true)
  const [provider, setProvider] = React.useState("vicom")
  const [min, setMin] = React.useState("50")
  const [max, setMax] = React.useState("20000")
  const [costPct, setCostPct] = React.useState("100")
  const [loadedSettings, setLoadedSettings] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  React.useEffect(() => {
    const ctrl = new AbortController()
    getAirtimeOverview(ctrl.signal)
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [tick])

  React.useEffect(() => {
    const ctrl = new AbortController()
    Promise.all([
      getSettingsGroup("data", ctrl.signal),
      getSettingsGroup("features", ctrl.signal),
    ])
      .then(([dataSettings, features]) => {
        const v = (list: Setting[], key: string) =>
          list.find((s) => s.key === key)?.value
        setProvider(String(v(dataSettings, "data.airtime_provider") ?? "vicom"))
        setMin(String(v(dataSettings, "data.airtime_min_ngn") ?? "50"))
        setMax(String(v(dataSettings, "data.airtime_max_ngn") ?? "20000"))
        setCostPct(String(v(dataSettings, "data.airtime_cost_pct") ?? "100"))
        setEnabled(Boolean(v(features, "features.airtime") ?? true))
        setLoadedSettings(true)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [])

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      await updateSettingsGroup("data", {
        airtime_provider: provider,
        airtime_min_ngn: Number(min),
        airtime_max_ngn: Number(max),
        airtime_cost_pct: costPct,
      })
      await updateSettingsGroup("features", { airtime: enabled })
      toast.success("Airtime settings saved", "Quotes use them right away.")
      setTick((t) => t + 1)
    } catch (err) {
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(
            Object.entries(err.errors).map(([k, v]) => [k, v[0]])
          )
        )
      toast.error("Couldn't save", errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Airtime top-ups for Nigerian numbers, sold through one of the data suppliers."
      />
      <SubNav items={SUBNAV} />

      {error && (
        <Notice tone="danger" title="Couldn't load airtime">
          {error}
        </Notice>
      )}

      {data && (
        <Notice
          tone={data.available ? "info" : "warning"}
          title={
            data.available ? "Airtime is on sale" : "Airtime is not on sale"
          }
        >
          {data.available
            ? `Customers can top up ₦${data.min.toLocaleString()} to ₦${data.max.toLocaleString()} through ${data.provider?.label ?? "the supplier"} (${data.provider?.slug}).`
            : (REASONS[data.reason ?? ""] ?? "Check the settings below.")}
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Settings"
            description="Who sells airtime, the limits and what it costs us."
          />
          <div className="space-y-4 px-5 pb-5">
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>
                <span className="font-medium">Sell airtime</span>
                <span className="block text-xs text-muted-foreground">
                  Off hides it from customers.
                </span>
              </span>
              <Switch
                label="Sell airtime"
                checked={enabled}
                onCheckedChange={setEnabled}
                disabled={!loadedSettings}
              />
            </label>
            <Field label="Airtime supplier" error={errors.airtime_provider}>
              <Select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                disabled={!loadedSettings}
              >
                {SUPPLIERS.map((s) => (
                  <option key={s} value={s}>
                    {SUPPLIER_NAMES[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Smallest (₦)" error={errors.airtime_min_ngn}>
                <Input
                  type="number"
                  min={10}
                  value={min}
                  onChange={(e) => setMin(e.target.value)}
                  disabled={!loadedSettings}
                />
              </Field>
              <Field label="Largest (₦)" error={errors.airtime_max_ngn}>
                <Input
                  type="number"
                  min={50}
                  value={max}
                  onChange={(e) => setMax(e.target.value)}
                  disabled={!loadedSettings}
                />
              </Field>
            </div>
            <Field
              label="Supplier charges (% of face value)"
              hint="e.g. 97 when the supplier gives you 3% off. Sets our cost and profit."
              error={errors.airtime_cost_pct}
            >
              <Input
                type="number"
                min={50}
                max={100}
                step="0.1"
                value={costPct}
                onChange={(e) => setCostPct(e.target.value)}
                disabled={!loadedSettings}
              />
            </Field>
            <Button
              onClick={save}
              disabled={saving || !loadedSettings}
              className="w-full"
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Save
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-3">
          <CardHeader
            title="Networks"
            description={`What an end user pays for a ₦${(data?.sample_ngn ?? 1000).toLocaleString()} top-up. Set a price override per network for airtime-only margins.`}
          />
          {!data ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-5 animate-spin text-primary" />
            </div>
          ) : (
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">
                      Network
                    </th>
                    <th className="px-4 py-2.5 text-left font-medium">
                      Supplier ID
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      End-user price
                    </th>
                    <th className="px-4 py-2.5 text-left font-medium">
                      Markup
                    </th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.networks.map((n) => (
                    <tr key={n.id}>
                      <td className="px-4 py-3">
                        <span className="font-medium">{n.name}</span>
                        {!n.is_active && (
                          <Badge tone="neutral" className="ml-2">
                            Off
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {n.provider_network_id ? (
                          <span className="font-mono">
                            {n.provider_network_id}
                          </span>
                        ) : (
                          <Link
                            to="/data/mappings"
                            className="text-warning hover:underline"
                          >
                            Not mapped
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {n.end_user_price
                          ? money(
                              Number(n.end_user_price.amount),
                              n.end_user_price.currency
                            )
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <OverrideCell
                          vertical="data"
                          serviceKey={n.service_key}
                          overrides={n.overrides}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            setOverrideFor(
                              presetService({
                                vertical: "data",
                                service_key: n.service_key,
                                name: `${n.name} airtime`,
                                detail: `Priced as a ₦${data.sample_ngn.toLocaleString()} top-up`,
                                provider_id: data.provider?.id ?? 0,
                                supplier_label: data.provider?.label ?? "",
                                cost_usd: null,
                                is_active: data.available,
                                overrides: n.overrides,
                              })
                            )
                          }
                        >
                          <Percent /> Override
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <OverrideDialog
        open={overrideFor !== null}
        onOpenChange={(o) => !o && setOverrideFor(null)}
        override={null}
        preset={overrideFor}
        defaultVertical="data"
        rules={rules}
        onSaved={(o) => {
          toast.success(
            "Override added",
            `${o.service?.name ?? o.service_key}. New quotes use it right away.`
          )
          setTick((t) => t + 1)
        }}
      />
    </div>
  )
}

/* ------------------------------- VTU endpoints ------------------------------ */

const ENDPOINTS: {
  name: string
  label: string
  hint: string
  suppliers?: string[]
}[] = [
  {
    name: "balance_path",
    label: "Balance",
    hint: "GET: our wallet with the supplier (also the connection test).",
  },
  {
    name: "plans_path",
    label: "Plan list",
    hint: "GET: the plans we sync.",
    suppliers: ["vicom", "msorg"],
  },
  { name: "data_path", label: "Buy data", hint: "POST: a data purchase." },
  {
    name: "airtime_path",
    label: "Buy airtime",
    hint: "POST: an airtime top-up. Empty: no airtime from this supplier.",
  },
  {
    name: "requery_path",
    label: "Status check",
    hint: "GET: where a purchase stands. Use {request_id} or {provider_reference}. Empty: none.",
  },
]

/**
 * BitraHQ's VTU provider editor: each supplier's base URL and endpoint
 * paths. What each call sends and reads stays in code; a supplier that
 * moves an endpoint only needs its path changed here.
 */
export function VtuEndpointsPage() {
  usePageTitle("VTU endpoints")
  const toast = useToast()
  // Each supplier's base URL is the owner's to change; others edit paths only.
  const owner = isOwner(useAuth().user)
  const [settings, setSettings] = React.useState<Setting[] | null>(null)
  const [values, setValues] = React.useState<Record<string, string>>({})
  const [providers, setProviders] = React.useState<AdminProvider[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState<string | null>(null)
  const [testing, setTesting] = React.useState<string | null>(null)
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  const load = React.useCallback((signal?: AbortSignal) => {
    getSettingsGroup("data", signal)
      .then((list) => {
        setSettings(list)
        setValues(
          Object.fromEntries(
            list.map((s) => [s.name, s.value === null ? "" : String(s.value)])
          )
        )
      })
      .catch((err) => !signal?.aborted && setError(errorMessage(err)))
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    listAdminProviders(ctrl.signal)
      .then((all) => setProviders(all.filter((p) => p.vertical === "data")))
      .catch(() => {})
    return () => ctrl.abort()
  }, [load])

  const setting = (name: string) => settings?.find((s) => s.name === name)

  const save = async (slug: string) => {
    setSaving(slug)
    setErrors({})
    const names = [
      ...(owner ? ["base_url"] : []),
      ...ENDPOINTS.map((e) => e.name),
    ]
      .map((n) => `${slug}_${n}`)
      .filter((n) => setting(n))
    const changed: Record<string, SettingValue> = {}
    for (const n of names) {
      const before = setting(n)?.value
      const now = values[n]?.trim() ?? ""
      if ((before === null ? "" : String(before)) !== now)
        changed[n] = now === "" ? null : now
    }
    if (Object.keys(changed).length === 0) {
      setSaving(null)
      toast.info("Nothing changed", SUPPLIER_NAMES[slug])
      return
    }
    try {
      await updateSettingsGroup("data", changed)
      toast.success(
        `${SUPPLIER_NAMES[slug]} endpoints saved`,
        "The next call uses them."
      )
      load()
    } catch (err) {
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(
            Object.entries(err.errors).map(([k, v]) => [k, v[0]])
          )
        )
      toast.error("Couldn't save", errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  const test = async (slug: string) => {
    const p = providers.find((x) => x.slug === slug)
    if (!p) return
    setTesting(slug)
    try {
      const reading = await refreshProviderBalance(p.id)
      if (reading.status === "unavailable")
        toast.warning(
          "Connection failed",
          reading.error ?? "The supplier did not answer."
        )
      else
        toast.success(
          "Connected",
          reading.balance
            ? `Balance ${money(Number(reading.balance.amount), reading.balance.currency)}`
            : "The supplier answered."
        )
    } catch (err) {
      toast.error("Couldn't test", errorMessage(err))
    } finally {
      setTesting(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Where each VTU supplier's API lives. Keys are in Settings → Data."
      />
      <SubNav items={SUBNAV} />

      {error && (
        <Notice tone="danger" title="Couldn't load the endpoints">
          {error}
        </Notice>
      )}
      <Notice title="Change these only when a supplier moves an endpoint">
        Paths are relative to the base URL. A wrong purchase path makes
        purchases fail and refund; test the connection after changing the base
        URL or balance path. Every change is in the audit log.
      </Notice>

      {!settings ? (
        !error && (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        )
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          {SUPPLIERS.map((slug) => {
            const base = (values[`${slug}_base_url`] ?? "").replace(/\/+$/, "")
            const provider = providers.find((p) => p.slug === slug)
            return (
              <Card key={slug}>
                <CardHeader
                  title={SUPPLIER_NAMES[slug]}
                  description={
                    provider
                      ? `${provider.label} · ${provider.is_enabled ? "switched on" : "switched off"}`
                      : undefined
                  }
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => test(slug)}
                      disabled={testing === slug || !provider}
                    >
                      {testing === slug ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <PlugZap />
                      )}{" "}
                      Test
                    </Button>
                  }
                />
                <div className="space-y-3 px-5 pb-5">
                  {owner && (
                    <PathField
                      name={`${slug}_base_url`}
                      label="Base URL"
                      hint="e.g. https://example.com/api"
                      setting={setting(`${slug}_base_url`)}
                      value={values[`${slug}_base_url`] ?? ""}
                      error={errors[`${slug}_base_url`]}
                      onChange={(v) =>
                        setValues((x) => ({ ...x, [`${slug}_base_url`]: v }))
                      }
                    />
                  )}
                  {ENDPOINTS.filter(
                    (e) => !e.suppliers || e.suppliers.includes(slug)
                  ).map((e) => {
                    const name = `${slug}_${e.name}`
                    const path = values[name] ?? ""
                    return (
                      <PathField
                        key={name}
                        name={name}
                        label={e.label}
                        hint={
                          path && base
                            ? `${base}/${path.replace(/^\/+/, "")}`
                            : e.hint
                        }
                        setting={setting(name)}
                        value={path}
                        error={errors[name]}
                        onChange={(v) =>
                          setValues((x) => ({ ...x, [name]: v }))
                        }
                      />
                    )
                  })}
                  <Button
                    onClick={() => save(slug)}
                    disabled={saving === slug}
                    className="w-full"
                  >
                    {saving === slug ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Save />
                    )}{" "}
                    Save {SUPPLIER_NAMES[slug]}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

function PathField({
  label,
  hint,
  setting,
  value,
  error,
  onChange,
}: {
  name: string
  label: string
  hint: string
  setting?: Setting
  value: string
  error?: string
  onChange: (v: string) => void
}) {
  const def =
    setting?.default === null || setting?.default === undefined
      ? ""
      : String(setting.default)
  return (
    <Field label={label} hint={hint} error={error}>
      <div className="flex gap-1.5">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="font-mono text-xs"
          spellCheck={false}
        />
        {value !== def && (
          <Button
            variant="ghost"
            size="icon-sm"
            title={`Back to the default${def ? ` (${def})` : " (empty)"}`}
            aria-label="Back to the default"
            onClick={() => onChange(def)}
          >
            <RotateCcw />
          </Button>
        )}
      </div>
    </Field>
  )
}
