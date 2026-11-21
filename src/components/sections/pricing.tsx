import * as React from "react"
import { Loader2, RotateCcw, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/ui/modal"
import { useToast } from "@/components/ui/toast"
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  Switch,
} from "@/components/ui/kit"
import { SectionTitle } from "@/components/sections/overview"
import { DEFAULT_PRICING, SERVICES, type ServicePricing } from "@/data/mock"
import { cn } from "@/lib/utils"

interface Settings {
  brandName: string
  brandColor: string
  supportEmail: string
  fxRate: string
  maintenance: boolean
  registrations: boolean
  pricing: ServicePricing[]
}

const INITIAL: Settings = {
  brandName: "GoFlexa",
  brandColor: "#fe6303",
  supportEmail: "help@goflexa.co",
  fxRate: "1612.40",
  maintenance: false,
  registrations: true,
  pricing: DEFAULT_PRICING,
}

type Errors = Partial<Record<"brandName" | "supportEmail" | "fxRate", string>> &
  Record<string, string | undefined>

function validate(s: Settings): Errors {
  const e: Errors = {}
  if (!s.brandName.trim()) e.brandName = "Brand name is required."
  if (!/^\S+@\S+\.\S+$/.test(s.supportEmail))
    e.supportEmail = "Enter a valid email address."
  const fx = Number(s.fxRate)
  if (!s.fxRate.trim() || Number.isNaN(fx) || fx <= 0)
    e.fxRate = "Enter a rate greater than zero."
  s.pricing.forEach((p) => {
    const m = p.markup
    if (Number.isNaN(m) || m < 0 || m > 200) e[`markup-${p.key}`] = "0 to 200"
  })
  return e
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function PricingSection() {
  const toast = useToast()
  const confirm = useConfirm()
  const [saved, setSaved] = React.useState<Settings>(INITIAL)
  const [draft, setDraft] = React.useState<Settings>(INITIAL)
  const [errors, setErrors] = React.useState<Errors>({})
  const [saving, setSaving] = React.useState(false)

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft)

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const setService = (key: string, change: Partial<ServicePricing>) =>
    setDraft((d) => ({
      ...d,
      pricing: d.pricing.map((p) => (p.key === key ? { ...p, ...change } : p)),
    }))

  const applyBrandColor = (color: string) => {
    document.documentElement.style.setProperty("--primary", color)
    document.documentElement.style.setProperty("--ring", color)
  }

  const save = async () => {
    const found = validate(draft)
    setErrors(found)
    if (Object.values(found).some(Boolean)) {
      toast.error(
        "Fix the highlighted fields",
        "Some values are invalid, so nothing was saved."
      )
      return
    }
    setSaving(true)
    try {
      await toast.promise(wait(1100), {
        loading: "Saving settings…",
        success: "Settings saved",
        error: "Could not save settings",
      })
      applyBrandColor(draft.brandColor)
      setSaved(draft)
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    const ok = await confirm({
      title: "Discard unsaved changes?",
      description: "Every field goes back to its last saved value.",
      confirmLabel: "Discard changes",
      tone: "warning",
    })
    if (!ok) return
    setDraft(saved)
    setErrors({})
    toast.info("Changes discarded")
  }

  return (
    <section id="pricing" className="scroll-mt-24 space-y-5">
      <SectionTitle
        title="Pricing & settings"
        description="Everything business-level is configurable here, not in code."
        action={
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
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Brand & currency"
            description="Name, colour and exchange rate used across the user app."
          />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <Field label="Brand name" error={errors.brandName}>
              <Input
                value={draft.brandName}
                onChange={(e) => set("brandName", e.target.value)}
                aria-invalid={Boolean(errors.brandName)}
              />
            </Field>
            <Field label="Support email" error={errors.supportEmail}>
              <Input
                type="email"
                value={draft.supportEmail}
                onChange={(e) => set("supportEmail", e.target.value)}
                aria-invalid={Boolean(errors.supportEmail)}
              />
            </Field>
            <Field
              label="USD to NGN rate"
              error={errors.fxRate}
              hint="Used to show local prices to customers."
            >
              <Input
                inputMode="decimal"
                value={draft.fxRate}
                onChange={(e) => set("fxRate", e.target.value)}
                aria-invalid={Boolean(errors.fxRate)}
              />
            </Field>
            <Field
              label="Brand colour"
              hint="Applied to buttons, links and highlights."
            >
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick brand colour"
                  value={draft.brandColor}
                  onChange={(e) => set("brandColor", e.target.value)}
                  className="size-10 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
                />
                <Input
                  value={draft.brandColor}
                  onChange={(e) => set("brandColor", e.target.value)}
                  className="font-mono uppercase"
                  maxLength={7}
                />
              </div>
            </Field>
          </div>

          <div className="space-y-1 border-t px-5 py-4">
            <ToggleRow
              title="Maintenance mode"
              description="Shows a maintenance page to customers. Admins can still sign in."
              checked={draft.maintenance}
              onChange={(v) => set("maintenance", v)}
            />
            <ToggleRow
              title="Open registrations"
              description="Allow new customers to create accounts."
              checked={draft.registrations}
              onChange={(v) => set("registrations", v)}
            />
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Service markups"
            description="Percentage added on top of supplier cost."
          />
          <ul className="divide-y px-5 pb-3">
            {SERVICES.map((s) => {
              const p = draft.pricing.find((x) => x.key === s.key)!
              const err = errors[`markup-${s.key}`]
              return (
                <li key={s.key} className="flex items-center gap-3 py-3">
                  <Switch
                    label={`Enable ${s.label}`}
                    checked={p.enabled}
                    onCheckedChange={(v) => setService(s.key, { enabled: v })}
                  />
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm font-medium",
                      !p.enabled && "text-muted-foreground line-through"
                    )}
                  >
                    {s.label}
                  </span>
                  <div className="relative w-24">
                    <Input
                      type="number"
                      min={0}
                      max={200}
                      aria-label={`${s.label} markup percent`}
                      aria-invalid={Boolean(err)}
                      disabled={!p.enabled}
                      value={Number.isNaN(p.markup) ? "" : p.markup}
                      onChange={(e) =>
                        setService(s.key, {
                          markup:
                            e.target.value === ""
                              ? NaN
                              : Number(e.target.value),
                        })
                      }
                      className="h-9 pr-7 text-right"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
                      %
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <Button variant="outline" disabled={!dirty || saving} onClick={reset}>
          <RotateCcw /> Discard
        </Button>
        <Button disabled={!dirty || saving} onClick={save}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}
          Save changes
        </Button>
      </div>
    </section>
  )
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <Switch label={title} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}
