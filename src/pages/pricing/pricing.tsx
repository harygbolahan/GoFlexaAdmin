import * as React from "react"
import { Link } from "react-router-dom"
import {
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  MenuSeparator,
  Select,
} from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { FormDialog, type FormFieldDef } from "@/components/ui/form-dialog"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  TIERS,
  VERTICALS,
  tierLabel,
  verticalLabel,
  wait,
  type UserTier,
  type Vertical,
} from "@/data/common"
import {
  FX_RATES,
  MARKUPS,
  MIN_MARGIN,
  PRICE_OVERRIDES,
  type FxRate,
  type MarkupType,
  type PriceOverride,
} from "@/data/finance"
import { dateTime, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const SUBNAV = [
  { to: "/pricing/markups", label: "Tier markups" },
  { to: "/pricing/overrides", label: "Service overrides" },
  { to: "/pricing/fx-rates", label: "FX rates" },
]

const markupText = (type: MarkupType, value: number) =>
  type === "percent" ? `${value}%` : `+${usd(value)}`

/* --------------------------------- Markups --------------------------------- */

type Draft = Record<
  Vertical,
  Record<UserTier, { type: MarkupType; value: string }>
>

const toDraft = (m: typeof MARKUPS): Draft =>
  Object.fromEntries(
    VERTICALS.map((v) => [
      v.key,
      Object.fromEntries(
        TIERS.map((t) => [
          t.key,
          { type: m[v.key][t.key].type, value: String(m[v.key][t.key].value) },
        ])
      ),
    ])
  ) as Draft

export function MarkupsPage() {
  usePageTitle("Tier markups")
  const toast = useToast()
  const confirm = useConfirm()
  const [saved, setSaved] = React.useState(() => ({
    markups: toDraft(MARKUPS),
    pct: String(MIN_MARGIN.pct),
    flat: String(MIN_MARGIN.flat),
  }))
  const [draft, setDraft] = React.useState(saved)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const [sampleCost, setSampleCost] = React.useState("10")

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft)

  const setCell = (
    v: Vertical,
    t: UserTier,
    change: Partial<{ type: MarkupType; value: string }>
  ) => {
    setDraft((d) => ({
      ...d,
      markups: {
        ...d.markups,
        [v]: { ...d.markups[v], [t]: { ...d.markups[v][t], ...change } },
      },
    }))
    setErrors((e) => ({ ...e, [`${v}.${t}`]: "" }))
  }

  const sell = (m: { type: MarkupType; value: string }): number | null => {
    const cost = Number(sampleCost)
    const value = Number(m.value)
    if (Number.isNaN(cost) || Number.isNaN(value)) return null
    const floor = Math.max(cost * (Number(draft.pct) / 100), Number(draft.flat))
    const priced =
      m.type === "percent" ? cost * (1 + value / 100) : cost + value
    return Math.max(priced, cost + floor)
  }

  const save = async () => {
    const found: Record<string, string> = {}
    for (const v of VERTICALS)
      for (const t of TIERS) {
        const n = Number(draft.markups[v.key][t.key].value)
        if (
          draft.markups[v.key][t.key].value.trim() === "" ||
          Number.isNaN(n) ||
          n < 0 ||
          n > 1000
        )
          found[`${v.key}.${t.key}`] = "0 to 1000"
      }
    if (
      Number.isNaN(Number(draft.pct)) ||
      Number(draft.pct) < 0 ||
      Number(draft.pct) > 1000
    )
      found.pct = "Enter 0 to 1000."
    if (Number.isNaN(Number(draft.flat)) || Number(draft.flat) < 0)
      found.flat = "Enter 0 or more."
    setErrors(found)
    if (Object.keys(found).length) {
      toast.error(
        "Fix the highlighted fields",
        "Some values are invalid, so nothing was saved."
      )
      return
    }
    setSaving(true)
    try {
      await toast.promise(wait(1000), {
        loading: "Saving markups…",
        success: "Markups saved. New quotes use them right away.",
        error: "Could not save",
      })
      setSaved(draft)
    } finally {
      setSaving(false)
    }
  }

  const discard = async () => {
    const ok = await confirm({
      title: "Discard unsaved changes?",
      description: "Every markup goes back to its last saved value.",
      confirmLabel: "Discard changes",
      tone: "warning",
    })
    if (!ok) return
    setDraft(saved)
    setErrors({})
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="Selling price is the supplier's cost plus a markup, set per service type and customer tier."
        meta={
          dirty ? (
            <Badge tone="warning" dot>
              Unsaved changes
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
      <SubNav items={SUBNAV} />

      <Card className="overflow-hidden">
        <CardHeader
          title="Markup by tier"
          description="Percent adds a share of the cost; flat adds a fixed USD amount. Per-service overrides take priority."
          action={
            <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
              Preview with a cost of
              <Input
                inputMode="decimal"
                value={sampleCost}
                onChange={(e) => setSampleCost(e.target.value)}
                aria-label="Sample supplier cost in USD"
                className="h-8 w-20 text-right"
              />
            </label>
          }
        />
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
                    const cell = draft.markups[v.key][t.key]
                    const err = errors[`${v.key}.${t.key}`]
                    const price = sell(cell)
                    return (
                      <td key={t.key} className="px-3 py-3 align-top">
                        <div className="flex gap-1.5">
                          <Select
                            aria-label={`${v.label} ${t.label} markup type`}
                            value={cell.type}
                            onChange={(e) =>
                              setCell(v.key, t.key, {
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
                              setCell(v.key, t.key, { value: e.target.value })
                            }
                            className="h-9 w-20 text-right"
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
                            : price === null
                              ? "—"
                              : `${usd(Number(sampleCost))} → ${usd(price)}`}
                        </p>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Minimum margin"
          description="A sale is never priced below cost plus this, so a stale FX rate can't make a sale lose money. The larger of the two applies."
        />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label="Minimum margin (% of cost)" error={errors.pct}>
            <Input
              inputMode="decimal"
              value={draft.pct}
              onChange={(e) => {
                setDraft((d) => ({ ...d, pct: e.target.value }))
                setErrors((x) => ({ ...x, pct: "" }))
              }}
              aria-invalid={Boolean(errors.pct)}
            />
          </Field>
          <Field label="Minimum margin (flat, USD)" error={errors.flat}>
            <Input
              inputMode="decimal"
              value={draft.flat}
              onChange={(e) => {
                setDraft((d) => ({ ...d, flat: e.target.value }))
                setErrors((x) => ({ ...x, flat: "" }))
              }}
              aria-invalid={Boolean(errors.flat)}
            />
          </Field>
        </div>
      </Card>
    </div>
  )
}

/* -------------------------------- Overrides -------------------------------- */

export function OverridesPage() {
  usePageTitle("Service overrides")
  const toast = useToast()
  const confirm = useConfirm()
  const [rows, setRows] = React.useState(PRICE_OVERRIDES)
  const [vertical, setVertical] = React.useState("all")
  const [dialog, setDialog] = React.useState<{
    override: PriceOverride | null
  } | null>(null)

  const visible = rows.filter(
    (o) => vertical === "all" || o.vertical === vertical
  )

  const fields: FormFieldDef[] = [
    {
      name: "vertical",
      label: "Service type",
      type: "select",
      half: true,
      options: VERTICALS.map((v) => ({ value: v.key, label: v.label })),
    },
    {
      name: "tier",
      label: "Applies to",
      type: "select",
      half: true,
      options: [
        { value: "", label: "Every tier" },
        ...TIERS.map((t) => ({ value: t.key, label: t.label })),
      ],
    },
    {
      name: "service_label",
      label: "Service",
      required: true,
      hint: "The catalogue item this applies to.",
      placeholder: "e.g. Instagram followers",
    },
    {
      name: "markup_type",
      label: "Markup type",
      type: "select",
      half: true,
      options: [
        { value: "percent", label: "Percent" },
        { value: "flat", label: "Flat (USD)" },
      ],
    },
    {
      name: "markup_value",
      label: "Value",
      type: "number",
      min: 0,
      required: true,
      half: true,
    },
    {
      name: "is_active",
      label: "Active",
      type: "switch",
      hint: "Turn off to fall back to the tier markup without deleting it.",
    },
  ]

  const remove = async (o: PriceOverride) => {
    const ok = await confirm({
      title: "Delete this override?",
      description: `${o.service_label} goes back to the tier markup.`,
      confirmLabel: "Delete override",
      tone: "danger",
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== o.id))
    toast.error("Override deleted")
  }

  const columns: Column<PriceOverride>[] = [
    {
      id: "service",
      header: "Service",
      sortValue: (o) => o.service_label.toLowerCase(),
      cell: (o) => (
        <div>
          <p className="font-medium">{o.service_label}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {o.service_key}
          </p>
        </div>
      ),
    },
    {
      id: "vertical",
      header: "Type",
      sortValue: (o) => o.vertical,
      cell: (o) => verticalLabel(o.vertical),
    },
    {
      id: "tier",
      header: "Applies to",
      cell: (o) =>
        o.tier ? (
          tierLabel(o.tier)
        ) : (
          <span className="text-muted-foreground">Every tier</span>
        ),
    },
    {
      id: "markup",
      header: "Markup",
      align: "right",
      cell: (o) => (
        <span className="font-medium tabular-nums">
          {markupText(o.markup_type, o.markup_value)}
        </span>
      ),
    },
    {
      id: "active",
      header: "Status",
      cell: (o) => <EnabledBadge enabled={o.is_active} on="Active" off="Off" />,
    },
    {
      id: "updated",
      header: "Updated",
      sortValue: (o) => o.updated_at,
      cell: (o) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(o.updated_at)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="Set a different markup for one service, optionally for one tier only."
        actions={
          <Button onClick={() => setDialog({ override: null })}>
            <Plus /> Add override
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(o) => o.id}
        minWidth={860}
        caption="Price overrides"
        empty={{
          title: "No overrides",
          description: "Every service uses the tier markup.",
        }}
        toolbar={
          <Select
            aria-label="Filter by service type"
            value={vertical}
            onChange={(e) => setVertical(e.target.value)}
            className="w-52"
          >
            <option value="all">All service types</option>
            {VERTICALS.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        actions={(o) => (
          <DropdownMenu
            triggerLabel={`Actions for ${o.service_label}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ override: o })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(o)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog?.override ? "Edit override" : "Add override"}
        fields={fields}
        initial={{
          vertical: dialog?.override?.vertical ?? "boosting",
          tier: dialog?.override?.tier ?? "",
          service_label: dialog?.override?.service_label ?? "",
          markup_type: dialog?.override?.markup_type ?? "percent",
          markup_value: dialog?.override?.markup_value.toString() ?? "",
          is_active: dialog?.override?.is_active ?? true,
        }}
        onSubmit={(v) => {
          const editing = dialog?.override ?? null
          const now = new Date().toISOString()
          const next: PriceOverride = {
            id: editing?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
            vertical: v.vertical as Vertical,
            service_key:
              editing?.service_key ??
              `${v.vertical}:custom:${String(v.service_label).toLowerCase().replace(/\W+/g, "-")}`,
            service_label: String(v.service_label),
            tier: v.tier ? (v.tier as UserTier) : null,
            markup_type: v.markup_type as MarkupType,
            markup_value: Number(v.markup_value),
            is_active: v.is_active === true,
            created_at: editing?.created_at ?? now,
            updated_at: now,
          }
          setRows((l) =>
            editing
              ? l.map((o) => (o.id === editing.id ? next : o))
              : [...l, next]
          )
          toast.success(
            editing ? "Override updated" : "Override added",
            next.service_label
          )
        }}
      />
    </div>
  )
}

/* --------------------------------- FX rates -------------------------------- */

export function FxRatesPage() {
  usePageTitle("FX rates")
  const toast = useToast()
  const [rows, setRows] = React.useState(FX_RATES)
  const [dialog, setDialog] = React.useState<{ rate: FxRate | null } | null>(
    null
  )

  const columns: Column<FxRate>[] = [
    {
      id: "currency",
      header: "Currency",
      sortValue: (r) => r.currency,
      cell: (r) => <span className="font-semibold">{r.currency}</span>,
    },
    {
      id: "rate",
      header: "Units per 1 USD",
      align: "right",
      sortValue: (r) => r.units_per_usd,
      cell: (r) => (
        <span className="tabular-nums">
          {r.units_per_usd.toLocaleString("en-US", {
            maximumFractionDigits: 4,
          })}
        </span>
      ),
    },
    {
      id: "usd",
      header: "USD per 1 unit",
      align: "right",
      cell: (r) => (
        <span className="text-muted-foreground tabular-nums">
          {(1 / r.units_per_usd).toFixed(6)}
        </span>
      ),
    },
    {
      id: "spread",
      header: "Spread",
      align: "right",
      sortValue: (r) => r.spread_pct,
      cell: (r) => <span className="tabular-nums">{r.spread_pct}%</span>,
    },
    {
      id: "updated",
      header: "Updated",
      sortValue: (r) => r.updated_at,
      cell: (r) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(r.updated_at)} by {r.updated_by}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing"
        description="Exchange rates are set by hand, never synced, so you control what customers are charged."
        actions={
          <Button onClick={() => setDialog({ rate: null })}>
            <Plus /> Add currency
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <Notice title="Where rates are used">
        NGN converts data supplier costs to USD. Local-currency deposits through
        Bachs convert at the rate, minus the spread. Review the{" "}
        <Link
          to="/settings/payments"
          className="font-medium text-primary hover:underline"
        >
          payment settings
        </Link>{" "}
        for limits and fees.
      </Notice>
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(r) => r.currency}
        initialSort={{ id: "currency", dir: "asc" }}
        minWidth={760}
        caption="FX rates"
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
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={
          dialog?.rate ? `Edit ${dialog.rate.currency} rate` : "Add currency"
        }
        size="sm"
        fields={[
          {
            name: "currency",
            label: "Currency code",
            required: true,
            placeholder: "NGN",
            disabled: dialog?.rate !== null && dialog !== null,
            hint: "Three letters (ISO 4217).",
          },
          {
            name: "units_per_usd",
            label: "Units per 1 USD",
            type: "number",
            min: 0.000001,
            required: true,
          },
          {
            name: "spread_pct",
            label: "Spread (%)",
            type: "number",
            min: 0,
            max: 50,
            hint: "Margin kept on conversions.",
          },
        ]}
        initial={{
          currency: dialog?.rate?.currency ?? "",
          units_per_usd: dialog?.rate?.units_per_usd.toString() ?? "",
          spread_pct: dialog?.rate?.spread_pct.toString() ?? "1",
        }}
        onSubmit={(v) => {
          const code = String(v.currency).trim().toUpperCase()
          if (!/^[A-Z]{3}$/.test(code)) {
            toast.error("Invalid currency code", "Use three letters, e.g. GHS.")
            return
          }
          const next: FxRate = {
            currency: code,
            units_per_usd: Number(v.units_per_usd),
            spread_pct: Number(v.spread_pct) || 0,
            updated_by: "you",
            updated_at: new Date().toISOString(),
          }
          setRows((l) =>
            l.some((r) => r.currency === code)
              ? l.map((r) => (r.currency === code ? next : r))
              : [...l, next]
          )
          toast.success(
            "Rate saved",
            `1 USD = ${next.units_per_usd.toLocaleString("en-US")} ${code}`
          )
        }}
      />
    </div>
  )
}
