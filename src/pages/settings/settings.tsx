import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  ChevronRight,
  Code,
  CreditCard,
  Gauge,
  Gift,
  KeyRound,
  Layers,
  LifeBuoy,
  Loader2,
  Mail,
  Palette,
  Phone,
  Rocket,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  ToggleRight,
  Upload,
  Wallet,
  Wifi,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  Select,
  Switch,
  Textarea,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { wait } from "@/data/common"
import {
  SETTING_GROUPS,
  settingGroupBySlug,
  type SettingField,
  type SettingGroup,
} from "@/data/settings"
import { NotFoundPage } from "@/pages/errors"
import { usePageTitle } from "@/lib/hooks"

const ICONS: Record<string, LucideIcon> = {
  Palette,
  ToggleRight,
  CreditCard,
  Wallet,
  Gauge,
  Layers,
  Phone,
  Rocket,
  Wifi,
  Smartphone,
  KeyRound,
  ShoppingCart,
  Gift,
  LifeBuoy,
  ShieldCheck,
  Code,
  Mail,
  Send,
}

/* ---------------------------------- Index ---------------------------------- */

export function SettingsIndexPage() {
  usePageTitle("Settings")
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Everything business-level is configured here, not in code: keys, limits, fees, toggles and labels. Changes apply immediately and are written to the audit log."
      />
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {SETTING_GROUPS.map((g) => {
          const Icon = ICONS[g.icon] ?? ToggleRight
          const secrets = g.sections
            .flatMap((s) => s.fields)
            .filter((f) => f.type === "secret")
          const missing = secrets.filter((f) => !f.secretSet).length
          return (
            <Link
              key={g.slug}
              to={`/settings/${g.slug}`}
              className="group rounded-2xl border bg-card p-5 shadow-xs transition-colors outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
              <h2 className="mt-3 font-heading text-base font-semibold">
                {g.label}
              </h2>
              <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">
                {g.description}
              </p>
              {missing > 0 && (
                <Badge tone="warning" className="mt-3">
                  {missing} key{missing > 1 ? "s" : ""} not set
                </Badge>
              )}
            </Link>
          )
        })}
        <Link
          to="/pricing/markups"
          className="group rounded-2xl border border-dashed bg-card p-5 transition-colors hover:border-primary/50"
        >
          <h2 className="font-heading text-base font-semibold">
            Pricing and FX
          </h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Tier markups, per-service overrides and exchange rates have their
            own pages.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
            Open pricing <ChevronRight className="size-3.5" />
          </span>
        </Link>
      </div>
    </div>
  )
}

/* ---------------------------------- Group ---------------------------------- */

type Values = Record<string, string | number | boolean | null>
/** Secrets are write-only: the draft holds only a newly typed value. */
type SecretDraft = Record<string, string>

export function SettingsGroupPage() {
  const { group } = useParams()
  const found = group ? settingGroupBySlug(group) : undefined
  if (!found) return <NotFoundPage />
  return <GroupForm key={found.slug} group={found} />
}

const initialValues = (g: SettingGroup): Values =>
  Object.fromEntries(
    g.sections
      .flatMap((s) => s.fields)
      .filter((f) => f.type !== "secret")
      .map((f) => [f.key, f.value])
  )

function GroupForm({ group }: { group: SettingGroup }) {
  usePageTitle(`${group.label} settings`)
  const toast = useToast()
  const confirm = useConfirm()
  const [saved, setSaved] = React.useState<Values>(() => initialValues(group))
  const [draft, setDraft] = React.useState<Values>(saved)
  const [secrets, setSecrets] = React.useState<SecretDraft>({})
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)

  const dirty =
    JSON.stringify(saved) !== JSON.stringify(draft) ||
    Object.values(secrets).some(Boolean)

  const set = (key: string, value: string | number | boolean | null) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => ({ ...e, [key]: "" }))
  }

  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {}
    for (const f of group.sections.flatMap((s) => s.fields)) {
      if (f.type === "secret") continue
      const v = draft[f.key]
      const text = v === null || v === undefined ? "" : String(v).trim()
      if (f.type === "int" && !/^-?\d+$/.test(text))
        found[f.key] = "Enter a whole number."
      else if (
        f.type === "decimal" &&
        text !== "" &&
        Number.isNaN(Number(text))
      )
        found[f.key] = "Enter a number."
      else if (f.type === "email" && text && !/^\S+@\S+\.\S+$/.test(text))
        found[f.key] = "Enter a valid email."
      else if (f.type === "url" && text && !/^https?:\/\/\S+/.test(text))
        found[f.key] = "Enter a full URL starting with https://."
      else if (f.type === "json" && text) {
        try {
          JSON.parse(text)
        } catch {
          found[f.key] = "This is not valid JSON."
        }
      } else if (f.type === "string" && f.key.endsWith("name") && !text)
        found[f.key] = "This cannot be empty."
    }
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
    setSaving(true)
    try {
      await toast.promise(wait(1000), {
        loading: "Saving settings…",
        success: "Settings saved and written to the audit log",
        error: "Could not save settings",
      })
      setSaved(draft)
      setSecrets({})
    } finally {
      setSaving(false)
    }
  }

  const discard = async () => {
    const ok = await confirm({
      title: "Discard unsaved changes?",
      description: "Every field goes back to its last saved value.",
      confirmLabel: "Discard changes",
      tone: "warning",
    })
    if (!ok) return
    setDraft(saved)
    setSecrets({})
    setErrors({})
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/settings", label: "Settings" }}
        title={group.label}
        description={group.description}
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

      {group.sections.some((s) =>
        s.fields.some((f) => f.type === "secret")
      ) && (
        <Notice title="Keys and secrets are write-only">
          They are stored encrypted and never shown again, only a hint of
          whether one is set. Type a new value to replace it.
        </Notice>
      )}

      {group.sections.map((section) => (
        <Card key={section.title}>
          <CardHeader title={section.title} description={section.description} />
          <div className="divide-y px-5 pb-2">
            {section.fields.map((f) => (
              <SettingRow
                key={f.key}
                field={f}
                value={draft[f.key] ?? null}
                secret={secrets[f.key] ?? ""}
                error={errors[f.key]}
                onChange={(v) => set(f.key, v)}
                onSecret={(v) => setSecrets((s) => ({ ...s, [f.key]: v }))}
              />
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}

function SettingRow({
  field: f,
  value,
  secret,
  error,
  onChange,
  onSecret,
}: {
  field: SettingField
  value: string | number | boolean | null
  secret: string
  error?: string
  onChange: (v: string | number | boolean | null) => void
  onSecret: (v: string) => void
}) {
  const toast = useToast()
  const text = value === null ? "" : String(value)

  if (f.type === "bool") {
    return (
      <div className="flex items-center justify-between gap-4 py-3.5">
        <div className="min-w-0">
          <p className="text-sm font-medium">{f.label}</p>
          <p className="text-[13px] text-muted-foreground">{f.description}</p>
          <code className="mt-0.5 block font-mono text-[11px] text-muted-foreground/70">
            {f.key}
          </code>
        </div>
        <Switch
          label={f.label}
          checked={value === true}
          onCheckedChange={onChange}
        />
      </div>
    )
  }

  let control: React.ReactNode
  switch (f.type) {
    case "text":
      control = (
        <Textarea
          value={text}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
        />
      )
      break
    case "json":
      control = (
        <Textarea
          value={text}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          spellCheck={false}
          className="font-mono text-[12px]"
        />
      )
      break
    case "enum":
      control = (
        <Select value={text} onChange={(e) => onChange(e.target.value)}>
          {f.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )
      break
    case "color":
      control = (
        <div className="flex items-center gap-2.5">
          <input
            type="color"
            aria-label={`Pick ${f.label}`}
            value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#000000"}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="size-10 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
          />
          <Input
            value={text}
            onChange={(e) => onChange(e.target.value)}
            maxLength={7}
            className="font-mono uppercase"
          />
        </div>
      )
      break
    case "image":
      control = (
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted p-1.5">
            <img
              src={text}
              alt=""
              className="max-h-full max-w-full object-contain"
            />
          </span>
          <Input value={text} onChange={(e) => onChange(e.target.value)} />
          <Button
            variant="outline"
            onClick={() =>
              toast.info(
                "Upload",
                "Image uploads are not part of this mock. Paste a URL instead."
              )
            }
          >
            <Upload /> Upload
          </Button>
        </div>
      )
      break
    case "secret":
      control = (
        <div className="flex items-center gap-3">
          <Input
            type="password"
            autoComplete="new-password"
            value={secret}
            onChange={(e) => onSecret(e.target.value)}
            placeholder={
              f.secretSet ? "•••••••••••• (set). Type to replace" : "Not set"
            }
          />
          <Badge tone={f.secretSet ? "success" : "warning"}>
            {f.secretSet ? "Set" : "Missing"}
          </Badge>
        </div>
      )
      break
    default:
      control = (
        <div className="relative">
          <Input
            type={f.type === "email" ? "email" : "text"}
            inputMode={
              f.type === "int" || f.type === "decimal" ? "decimal" : undefined
            }
            value={text}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(error)}
            className={f.unit ? "pr-14" : undefined}
          />
          {f.unit && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
              {f.unit}
            </span>
          )}
        </div>
      )
  }

  return (
    <div className="grid gap-x-8 gap-y-2 py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="min-w-0">
        <p className="text-sm font-medium">{f.label}</p>
        <p className="text-[13px] text-muted-foreground">{f.description}</p>
        <code className="mt-0.5 block font-mono text-[11px] text-muted-foreground/70">
          {f.key}
        </code>
      </div>
      <Field
        label={f.label}
        error={error}
        className="[&>span:first-child]:sr-only"
      >
        {control}
      </Field>
    </div>
  )
}
