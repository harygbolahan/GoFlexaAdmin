import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  ChevronRight,
  Eraser,
  Globe,
  Loader2,
  RotateCcw,
  Save,
  ToggleRight,
  Upload,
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
import { useAuth } from "@/auth/auth"
import { ApiError, errorMessage } from "@/lib/api/client"
import { isOwner, isSupplierUrlSetting } from "@/lib/owner"
import { resetPublicConfig } from "@/lib/api/config"
import {
  BRAND_ASSET_ACCEPT,
  BRAND_ASSET_MAX_KB,
  BRAND_ASSETS,
  getSettingsGroup,
  listAllSettings,
  updateSettingsGroup,
  uploadBrandAsset,
  type Setting,
  type SettingValue,
} from "@/lib/api/settings"
import { fullDateTime, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { NotFoundPage } from "@/pages/errors"
import {
  GROUPS_ELSEWHERE,
  SETTINGS_LAYOUT,
  groupLayout,
  labelFromName,
  type FieldLayout,
  type SectionLayout,
} from "./layout"
import { JsonEditor, cleanJson, isWideEditor } from "./json-controls"
import { XConversionsCheckPanel } from "./x-conversions-check"

/* --------------------------------- Shared ---------------------------------- */

function LoadState({
  error,
  what,
  onRetry,
}: {
  error: unknown
  what: string
  onRetry: () => void
}) {
  if (!error) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }
  return (
    <Notice tone="danger" title={`Couldn't load ${what}`}>
      {errorMessage(error)}{" "}
      <button
        type="button"
        onClick={onRetry}
        className="font-medium text-primary hover:underline"
      >
        Try again
      </button>
    </Notice>
  )
}

/* ---------------------------------- Index ---------------------------------- */

export function SettingsIndexPage() {
  usePageTitle("Settings")
  const [groups, setGroups] = React.useState<Record<string, Setting[]> | null>(
    null
  )
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAllSettings(ctrl.signal)
      .then((g) => {
        setGroups(g)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [version])

  const cards = React.useMemo(() => {
    if (!groups) return []
    const known = SETTINGS_LAYOUT.filter((g) => groups[g.slug]).map((g) => ({
      slug: g.slug,
      label: g.label,
      description: g.description,
      Icon: g.icon,
    }))
    const extra = Object.keys(groups)
      .filter((slug) => !groupLayout(slug) && !GROUPS_ELSEWHERE.includes(slug))
      .map((slug) => ({
        slug,
        label: labelFromName(slug),
        description: `${groups[slug].length} settings.`,
        Icon: ToggleRight,
      }))
    return [...known, ...extra].map((c) => ({
      ...c,
      missing: groups[c.slug].filter((s) => s.is_secret && s.value === null)
        .length,
    }))
  }, [groups])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Everything business-level is configured here, not in code: keys, limits, fees, toggles and labels. Changes apply immediately and are written to the audit log."
      />
      {!groups ? (
        <LoadState
          error={error}
          what="settings"
          onRetry={() => setVersion((v) => v + 1)}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {cards.map(({ slug, label, description, Icon, missing }) => (
            <Link
              key={slug}
              to={`/settings/${slug}`}
              className="group rounded-2xl border bg-card p-5 shadow-xs transition-colors outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
              <h2 className="mt-3 font-heading text-base font-semibold">
                {label}
              </h2>
              <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">
                {description}
              </p>
              {missing > 0 && (
                <Badge tone="warning" className="mt-3">
                  {missing} key{missing > 1 ? "s" : ""} not set
                </Badge>
              )}
            </Link>
          ))}
          <Link
            to="/pricing/markups"
            className="group rounded-2xl border border-dashed bg-card p-5 transition-colors hover:border-primary/50"
          >
            <h2 className="font-heading text-base font-semibold">
              Pricing and FX
            </h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Markups, minimum margins, per-service overrides and exchange
              rates have their own pages.
            </p>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">
              Open pricing <ChevronRight className="size-3.5" />
            </span>
          </Link>
        </div>
      )}
    </div>
  )
}

/* ------------------------------ Form values -------------------------------- */

/** What a form control holds: text for everything except switches. */
type FormValue = string | boolean

function toForm(s: Setting, value: SettingValue = s.value): FormValue {
  if (s.type === "bool") return value === true
  if (value === null || value === undefined) return ""
  if (s.type === "json") return JSON.stringify(value, null, 2)
  return String(value)
}

const RAW_TEXT = new Set(["text", "json"])

/** Turns a form value into what the API expects, or a message saying why it can't. */
function fromForm(
  s: Setting,
  form: FormValue
): { value: SettingValue } | { error: string } {
  if (s.type === "bool") return { value: form === true }
  const raw = String(form)
  const text = RAW_TEXT.has(s.type) ? raw : raw.trim()
  if (text.trim() === "") {
    return s.nullable ? { value: null } : { error: "This cannot be empty." }
  }
  switch (s.type) {
    case "int":
      return /^-?\d+$/.test(text)
        ? { value: Number(text) }
        : { error: "Enter a whole number." }
    case "decimal":
      return /^-?\d+(\.\d+)?$/.test(text)
        ? { value: text }
        : { error: "Enter a number, like 12.50." }
    case "json":
      try {
        return { value: JSON.parse(text) as SettingValue }
      } catch {
        return { error: "This is not valid JSON." }
      }
    case "email":
      return /^\S+@\S+\.\S+$/.test(text)
        ? { value: text }
        : { error: "Enter a valid email." }
    case "url":
      return /^https?:\/\/\S+$/i.test(text)
        ? { value: text }
        : { error: "Enter a full URL starting with https://." }
    default:
      return { value: text }
  }
}

/** Puts 422 messages ("colors.dark.accent": [...]) under their setting. */
function errorsByKey(group: string, err: ApiError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, messages] of Object.entries(err.errors)) {
    const [name, ...rest] = path.split(".")
    const key = `${group}.${name}`
    if (out[key]) continue
    out[key] = rest.length ? `${rest.join(".")}: ${messages[0]}` : messages[0]
  }
  return out
}

/* ---------------------------------- Group ---------------------------------- */

export function SettingsGroupPage() {
  const { group = "" } = useParams()
  const [settings, setSettings] = React.useState<Setting[] | null>(null)
  const [loaded, setLoaded] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup(group, ctrl.signal)
      .then((s) => {
        setSettings(s)
        setLoaded(group)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [group, version])

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!settings || loaded !== group) {
    return (
      <LoadState
        error={error}
        what="these settings"
        onRetry={() => setVersion((v) => v + 1)}
      />
    )
  }
  return (
    <GroupForm
      key={group}
      group={group}
      settings={settings}
      onSettings={setSettings}
    />
  )
}

/**
 * One supplier's keys and settings, editable inline on its own page: every
 * setting in `group` whose key starts with `prefix` (e.g. "numbers.fivesim_").
 */
export function SupplierSettings({
  group,
  prefix,
  title,
  description,
}: {
  group: string
  prefix: string
  title: string
  description?: string
}) {
  const [settings, setSettings] = React.useState<Setting[] | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getSettingsGroup(group, ctrl.signal)
      .then((s) => {
        setSettings(s)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [group, version])

  const embedded = React.useMemo<Embedded>(
    () => ({
      match: (s) => s.key.startsWith(prefix),
      title,
      description,
    }),
    [prefix, title, description]
  )

  if (!settings) {
    return (
      <LoadState
        error={error}
        what="the supplier's settings"
        onRetry={() => setVersion((v) => v + 1)}
      />
    )
  }
  if (!settings.some(embedded.match)) {
    return (
      <Notice title="No settings of its own">
        This supplier has nothing to configure here.
      </Notice>
    )
  }
  return (
    <GroupForm
      group={group}
      settings={settings}
      onSettings={setSettings}
      embedded={embedded}
    />
  )
}

interface PlacedField {
  setting: Setting
  layout: FieldLayout
}

/** Shows only some of a group's settings, inline on another page. */
interface Embedded {
  match: (s: Setting) => boolean
  title: string
  description?: string
}

function GroupForm({
  group,
  settings: allSettings,
  onSettings,
  embedded,
}: {
  group: string
  settings: Setting[]
  onSettings: (s: Setting[]) => void
  embedded?: Embedded
}) {
  const layout = groupLayout(group)
  const label = layout?.label ?? labelFromName(group)
  usePageTitle(`${label} settings`, !embedded)
  const owner = isOwner(useAuth().user)
  const settings = React.useMemo(
    () =>
      (embedded ? allSettings.filter(embedded.match) : allSettings).filter(
        // Supplier base URLs are the owner's to see and change.
        (s) => owner || !isSupplierUrlSetting(s.key)
      ),
    [allSettings, embedded, owner]
  )
  const toast = useToast()
  const confirm = useConfirm()

  const [edits, setEdits] = React.useState<Record<string, FormValue>>({})
  const [secrets, setSecrets] = React.useState<Record<string, string>>({})
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const [uploading, setUploading] = React.useState<string | null>(null)

  const byKey = React.useMemo(
    () => new Map(settings.map((s) => [s.key, s])),
    [settings]
  )
  const base = React.useMemo(
    () => Object.fromEntries(settings.map((s) => [s.key, toForm(s)])),
    [settings]
  )

  const sections = React.useMemo(() => {
    const placed = new Set<string>()
    const out: {
      title: string
      description?: string
      fields: PlacedField[]
      tool?: SectionLayout["tool"]
    }[] = []
    for (const section of layout?.sections ?? []) {
      const fields = section.fields.flatMap((f) => {
        const setting = byKey.get(f.key)
        if (!setting) return []
        placed.add(f.key)
        return [{ setting, layout: f }]
      })
      if (fields.length) out.push({ ...section, fields })
    }
    const rest = settings
      .filter((s) => !placed.has(s.key))
      .map((setting) => ({
        setting,
        layout: { key: setting.key, label: labelFromName(setting.name) },
      }))
    if (rest.length)
      out.push({ title: layout ? "Other" : "Settings", fields: rest })
    if (embedded) {
      return [
        {
          title: embedded.title,
          description: embedded.description,
          fields: out.flatMap((sec) => sec.fields),
        },
      ]
    }
    return out
  }, [layout, byKey, settings, embedded])

  const current = (key: string): FormValue =>
    key in edits ? edits[key] : base[key]

  const dirtyKeys = settings
    .filter((s) =>
      s.is_secret ? Boolean(secrets[s.key]) : current(s.key) !== base[s.key]
    )
    .map((s) => s.key)
  const dirty = dirtyKeys.length > 0

  React.useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const clearError = (key: string) =>
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e))

  const edit = (key: string, value: FormValue) => {
    setEdits((d) => ({ ...d, [key]: value }))
    clearError(key)
  }

  /** New settings from the server; edits to other fields survive. */
  const applyServer = (next: Setting[], doneKeys: string[]) => {
    onSettings(next)
    const done = new Set(doneKeys)
    setEdits((d) =>
      Object.fromEntries(Object.entries(d).filter(([k]) => !done.has(k)))
    )
    setSecrets((d) =>
      Object.fromEntries(Object.entries(d).filter(([k]) => !done.has(k)))
    )
  }

  const save = async () => {
    const payload: Record<string, SettingValue> = {}
    const found: Record<string, string> = {}
    for (const key of dirtyKeys) {
      const s = byKey.get(key)!
      if (s.is_secret) {
        payload[s.name] = secrets[key]
        continue
      }
      const result = fromForm(s, current(key))
      if ("error" in result) found[key] = result.error
      else {
        const editor = sections
          .flatMap((sec) => sec.fields)
          .find((x) => x.setting.key === key)?.layout.editor
        payload[s.name] =
          editor && s.type === "json"
            ? (cleanJson(editor, result.value) as SettingValue)
            : result.value
      }
    }
    setErrors(found)
    if (Object.keys(found).length) {
      toast.error(
        "Fix the highlighted fields",
        "Some values are invalid, so nothing was saved."
      )
      return
    }

    const risky = sections
      .flatMap((sec) => sec.fields)
      .filter(
        ({ setting, layout: f }) =>
          f.confirmOff &&
          dirtyKeys.includes(setting.key) &&
          base[setting.key] === true &&
          current(setting.key) === false
      )
    if (risky.length) {
      const ok = await confirm({
        title:
          risky.length === 1
            ? `Turn off ${risky[0].layout.label}?`
            : "Turn these off?",
        description: (
          <ul className="list-disc space-y-1 pl-5">
            {risky.map(({ layout: f }) => (
              <li key={f.key}>
                <span className="font-medium text-foreground">{f.label}</span>:{" "}
                {f.confirmOff}
              </li>
            ))}
          </ul>
        ),
        confirmLabel: "Save and turn off",
        tone: "warning",
      })
      if (!ok) return
    }

    setSaving(true)
    try {
      const { settings: next, changed } = await updateSettingsGroup(
        group,
        payload
      )
      applyServer(next, dirtyKeys)
      // Other pages read public settings (level names, for one) from a cached copy.
      resetPublicConfig()
      toast.success(
        "Settings saved",
        changed.length
          ? `${changed.length} setting${changed.length > 1 ? "s" : ""} updated and written to the audit log.`
          : "The values were the same as before, so nothing changed."
      )
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_FAILED") {
        setErrors(errorsByKey(group, err))
        toast.error(
          "Fix the highlighted fields",
          "The server rejected some values, so nothing was saved."
        )
      } else {
        toast.error("Couldn't save settings", errorMessage(err))
      }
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
    setEdits({})
    setSecrets({})
    setErrors({})
  }

  const clearSecret = (s: Setting, label: string) =>
    confirm({
      title: `Clear ${label}?`,
      description:
        "The stored value is deleted right away. Anything that uses it stops working until a new one is saved.",
      confirmLabel: "Clear it",
      tone: "danger",
      onConfirm: async () => {
        try {
          const { settings: next } = await updateSettingsGroup(group, {
            [s.name]: null,
          })
          applyServer(next, [s.key])
          toast.success(`${label} cleared`, "The change is in the audit log.")
        } catch (err) {
          toast.error("Couldn't clear it", errorMessage(err))
        }
      },
    })

  const upload = async (s: Setting, file: File) => {
    const asset = BRAND_ASSETS[s.key]
    if (!asset) return
    if (file.size > BRAND_ASSET_MAX_KB * 1024) {
      toast.error(
        "That file is too large",
        `The limit is ${BRAND_ASSET_MAX_KB / 1024} MB.`
      )
      return
    }
    setUploading(s.key)
    try {
      await uploadBrandAsset(asset, file)
      applyServer(await getSettingsGroup(group), [s.key])
      clearError(s.key)
      toast.success(
        "Uploaded",
        "It is live now and the change is in the audit log."
      )
    } catch (err) {
      if (err instanceof ApiError && err.field("file")) {
        setErrors((e) => ({ ...e, [s.key]: err.field("file")! }))
      }
      toast.error("Couldn't upload", errorMessage(err))
    } finally {
      setUploading(null)
    }
  }

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {dirty ? (
            <Badge tone="warning" dot>
              {dirtyKeys.length} unsaved change{dirtyKeys.length > 1 ? "s" : ""}
            </Badge>
          ) : (
            <Badge tone="success" dot>
              All changes saved
            </Badge>
          )}
          <div className="flex flex-wrap items-center gap-2">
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
          </div>
        </div>
      ) : (
        <PageHeader
          back={{ to: "/settings", label: "Settings" }}
          title={label}
          description={layout?.description}
          meta={
            dirty ? (
              <Badge tone="warning" dot>
                {dirtyKeys.length} unsaved change
                {dirtyKeys.length > 1 ? "s" : ""}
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
      )}

      {settings.some((s) => s.is_secret) && (
        <Notice title="Keys and secrets are write-only">
          They are stored encrypted and only the last four characters are ever
          shown. Type a new value to replace one, or clear it to remove it.
        </Notice>
      )}

      {sections.map((section) => (
        <Card key={section.title}>
          <CardHeader title={section.title} description={section.description} />
          <div className="divide-y px-5 pb-2">
            {section.fields.map(({ setting, layout: f }) => (
              <SettingRow
                key={setting.key}
                setting={setting}
                layout={f}
                value={current(setting.key)}
                secret={secrets[setting.key] ?? ""}
                error={errors[setting.key]}
                uploading={uploading === setting.key}
                onChange={(v) => edit(setting.key, v)}
                onSecret={(v) => {
                  setSecrets((d) => ({ ...d, [setting.key]: v }))
                  clearError(setting.key)
                }}
                onReset={() =>
                  edit(setting.key, toForm(setting, setting.default))
                }
                onClear={() => clearSecret(setting, f.label)}
                onUpload={(file) => upload(setting, file)}
              />
            ))}
          </div>
          {section.tool === "x-conversions-check" && (
            <XConversionsCheckPanel unsaved={dirty} />
          )}
        </Card>
      ))}
    </div>
  )
}

/* ----------------------------------- Row ----------------------------------- */

function SettingRow({
  setting: s,
  layout: f,
  value,
  secret,
  error,
  uploading,
  onChange,
  onSecret,
  onReset,
  onClear,
  onUpload,
}: {
  setting: Setting
  layout: FieldLayout
  value: FormValue
  secret: string
  error?: string
  uploading: boolean
  onChange: (v: FormValue) => void
  onSecret: (v: string) => void
  onReset: () => void
  onClear: () => void
  onUpload: (file: File) => void
}) {
  // At its default, the server value is the default in display form (image
  // defaults arrive as a relative path but their value as a full URL).
  const defaultForm = s.is_secret
    ? null
    : s.is_default
      ? toForm(s)
      : toForm(s, s.default)
  const savedDiffers = !s.is_secret && toForm(s) !== defaultForm
  const canReset = !s.is_secret && value !== defaultForm

  const info = (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{f.label}</p>
        {savedDiffers && (
          <span
            className="size-1.5 rounded-full bg-primary"
            title="Changed from the default"
            aria-label="Changed from the default"
          />
        )}
        {s.is_public && (
          <span title="Customers can see this value through the public config.">
            <Badge tone="info" className="gap-1 px-2 py-0 text-[11px]">
              <Globe className="size-3" /> Public
            </Badge>
          </span>
        )}
      </div>
      <p className="text-[13px] text-muted-foreground">
        {f.hint ?? s.description}
      </p>
      <code className="mt-0.5 block font-mono text-[11px] text-muted-foreground/70">
        {s.key}
      </code>
      {s.updated_at && (
        <p
          className="mt-0.5 text-[11px] text-muted-foreground/80"
          title={fullDateTime(s.updated_at)}
        >
          Changed {timeAgo(s.updated_at)}
          {s.updated_by_name ? ` by ${s.updated_by_name}` : ""}
        </p>
      )}
      {canReset && (
        <button
          type="button"
          onClick={onReset}
          className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
        >
          <RotateCcw className="size-3" /> Reset to default
        </button>
      )}
    </div>
  )

  if (s.type === "bool") {
    return (
      <div className="flex items-start justify-between gap-4 py-3.5">
        {info}
        <Switch
          label={f.label}
          checked={value === true}
          onCheckedChange={onChange}
        />
      </div>
    )
  }

  const text = String(value)
  let control: React.ReactNode

  if (f.control === "palette") {
    control = <PaletteEditor text={text} onChange={onChange} />
  } else if (f.control === "timezone") {
    control = (
      <TimezoneInput
        value={text}
        onChange={onChange}
        invalid={Boolean(error)}
      />
    )
  } else if (f.control === "code") {
    control = (
      <Textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        rows={Math.min(Math.max(text.split("\n").length, 6), 18)}
        placeholder="<!-- Paste the code here -->"
        className="font-mono text-[12px]"
      />
    )
  } else if (f.editor && s.type === "json") {
    control = (
      <JsonEditor
        editor={f.editor}
        text={text}
        onChange={onChange}
        label={f.label}
        invalid={Boolean(error)}
      />
    )
  } else if (s.is_secret) {
    const isSet = s.value !== null
    control = (
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <Input
          type="password"
          autoComplete="new-password"
          value={secret}
          onChange={(e) => onSecret(e.target.value)}
          aria-invalid={Boolean(error)}
          placeholder={isSet ? "Type to replace it" : "Not set"}
          className="min-w-0 flex-1"
        />
        <Badge tone={isSet ? "success" : "warning"} className="font-mono">
          {isSet ? `Set ${String(s.value)}` : "Missing"}
        </Badge>
        {isSet && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <Eraser /> Clear
          </Button>
        )}
      </div>
    )
  } else {
    switch (s.type) {
      case "text":
        control = (
          <Textarea
            value={text}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(error)}
          />
        )
        break
      case "json": {
        const lines = text.split("\n").length
        control = (
          <Textarea
            value={text}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(error)}
            spellCheck={false}
            rows={Math.min(Math.max(lines, 3), 14)}
            className="font-mono text-[12px]"
          />
        )
        break
      }
      case "enum":
        control = (
          <Select value={text} onChange={(e) => onChange(e.target.value)}>
            {s.nullable && <option value="">None</option>}
            {(s.options ?? []).map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        )
        break
      case "color":
        control = (
          <ColorInput label={f.label} value={text} onChange={onChange} />
        )
        break
      case "image":
        control = (
          <ImageInput
            value={text}
            onChange={onChange}
            invalid={Boolean(error)}
            canUpload={Boolean(BRAND_ASSETS[s.key])}
            // The email logo has light lettering, and email apps show no SVG.
            emailLogo={BRAND_ASSETS[s.key] === "logo-dark"}
            uploading={uploading}
            onUpload={onUpload}
          />
        )
        break
      default:
        control = (
          <div className="relative">
            <Input
              type={s.type === "email" ? "email" : "text"}
              inputMode={
                s.type === "int" || s.type === "decimal" ? "decimal" : undefined
              }
              value={text}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={Boolean(error)}
              placeholder={s.nullable ? "Empty" : undefined}
              className={f.unit ? "pr-16" : undefined}
            />
            {f.unit && (
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                {f.unit}
              </span>
            )}
          </div>
        )
    }
  }

  if (f.editor && s.type === "json") {
    const body = (
      <>
        {control}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </>
    )
    // Many inputs, so no wrapping <label>. Item lists get the full width.
    return isWideEditor(f.editor) ? (
      <div className="space-y-3 py-3.5">
        {info}
        {body}
      </div>
    ) : (
      <div className="grid gap-x-8 gap-y-2 py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        {info}
        <div className="space-y-1.5">{body}</div>
      </div>
    )
  }

  if (f.control === "code") {
    // Code needs the full width to be readable.
    return (
      <div className="space-y-3 py-3.5">
        {info}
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

  if (f.control === "palette") {
    // Many inputs: a wrapping <label> would send every click to the first one.
    return (
      <div className="space-y-3 py-3.5">
        {info}
        {control}
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    )
  }

  return (
    <div className="grid gap-x-8 gap-y-2 py-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      {info}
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

/* -------------------------------- Controls --------------------------------- */

const HEX = /^#[0-9a-f]{6}$/i

function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={`Pick ${label}`}
        value={HEX.test(value) ? value : "#000000"}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="size-10 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={7}
        aria-label={`${label} hex`}
        className="font-mono uppercase"
      />
    </div>
  )
}

type Palette = Record<string, Record<string, string>>

const THEMES = ["light", "dark"] as const
const ROLES = ["primary", "secondary", "accent", "background", "foreground"]

function PaletteEditor({
  text,
  onChange,
}: {
  text: string
  onChange: (v: string) => void
}) {
  let palette: Palette | null = null
  try {
    const parsed = JSON.parse(text) as unknown
    if (parsed && typeof parsed === "object") palette = parsed as Palette
  } catch {
    palette = null
  }

  if (!palette) {
    return (
      <Textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        className="font-mono text-[12px]"
      />
    )
  }

  const set = (theme: string, role: string, color: string) => {
    const next: Palette = {
      ...palette,
      [theme]: { ...(palette[theme] ?? {}), [role]: color },
    }
    onChange(JSON.stringify(next, null, 2))
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {THEMES.map((theme) => {
        const colors = palette[theme] ?? {}
        const pick = (role: string) =>
          HEX.test(colors[role] ?? "") ? colors[role] : undefined
        return (
          <div key={theme} className="space-y-2.5">
            <div
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5"
              style={{
                background: pick("background"),
                color: pick("foreground"),
              }}
            >
              <span className="text-[13px] font-semibold capitalize">
                {theme} theme
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    background: pick("primary"),
                    color: pick("background"),
                  }}
                >
                  Button
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: pick("accent") }}
                >
                  Link
                </span>
                <span
                  className="text-[11px]"
                  style={{ color: pick("secondary") }}
                >
                  Muted
                </span>
              </span>
            </div>
            {ROLES.map((role) => (
              <div
                key={role}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2"
              >
                <span className="text-[13px] text-muted-foreground capitalize">
                  {role}
                </span>
                <ColorInput
                  label={`${theme} ${role}`}
                  value={colors[role] ?? ""}
                  onChange={(v) => set(theme, role, v)}
                />
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

let timezones: string[] | null = null
function allTimezones(): string[] {
  if (!timezones) {
    const intl = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[]
    }
    const list = intl.supportedValuesOf?.("timeZone") ?? []
    timezones = list.includes("UTC") ? list : ["UTC", ...list]
  }
  return timezones
}

function TimezoneInput({
  value,
  onChange,
  invalid,
}: {
  value: string
  onChange: (v: string) => void
  invalid: boolean
}) {
  const id = React.useId()
  return (
    <>
      <Input
        list={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        placeholder="Start typing, e.g. Africa/Lagos"
        autoComplete="off"
      />
      <datalist id={id}>
        {allTimezones().map((tz) => (
          <option key={tz} value={tz} />
        ))}
      </datalist>
    </>
  )
}

function ImageInput({
  value,
  onChange,
  invalid,
  canUpload,
  emailLogo,
  uploading,
  onUpload,
}: {
  value: string
  onChange: (v: string) => void
  invalid: boolean
  canUpload: boolean
  emailLogo: boolean
  uploading: boolean
  onUpload: (file: File) => void
}) {
  const fileRef = React.useRef<HTMLInputElement>(null)
  // Remembers which URL failed, so typing a new one retries the preview.
  const [brokenSrc, setBrokenSrc] = React.useState<string | null>(null)
  const broken = brokenSrc === value

  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
      <span
        className={cn(
          "flex h-12 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border p-1.5",
          emailLogo ? "bg-[#17171A]" : "bg-muted"
        )}
      >
        {value && !broken ? (
          <img
            src={value}
            alt=""
            onError={() => setBrokenSrc(value)}
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-[11px] text-muted-foreground">No preview</span>
        )}
      </span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid}
        className="min-w-0 flex-1"
      />
      {canUpload && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept={emailLogo ? ".png,image/png" : BRAND_ASSET_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) onUpload(file)
            }}
          />
          <Button
            variant="outline"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? <Loader2 className="animate-spin" /> : <Upload />}{" "}
            Upload
          </Button>
        </>
      )}
    </div>
  )
}
