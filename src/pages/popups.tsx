import * as React from "react"
import { Loader2, MessageSquareMore, Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card, Field, Input, Switch, Textarea, type BadgeTone } from "@/components/ui/kit"
import { Modal, useConfirm } from "@/components/ui/modal"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  createPopup,
  deletePopup,
  FREQUENCIES,
  listPopups,
  PLACEMENTS,
  updatePopup,
  type Popup,
  type PopupInput,
  type PopupStatus,
} from "@/lib/api/popups"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const EMPTY: PopupInput = {
  title: "",
  body: null,
  button_text: null,
  button_url: null,
  frequency: "daily",
  placement: "dashboard",
  sort_order: 0,
  is_active: true,
  starts_at: null,
  ends_at: null,
}

const STATUS: Record<PopupStatus, { label: string; tone: BadgeTone }> = {
  live: { label: "Live", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  expired: { label: "Ended", tone: "neutral" },
  hidden: { label: "Off", tone: "neutral" },
}

/** An ISO time as the "yyyy-MM-ddTHH:mm" a datetime-local input wants (local time). */
function toLocalInput(iso: string | null): string {
  if (!iso) return ""
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const fromLocalInput = (value: string): string | null =>
  value ? new Date(value).toISOString() : null

/** The popup as customers see it: heading, text, the action button and Dismiss. */
function PopupPreview({
  title,
  body,
  buttonText,
}: {
  title: string
  body: string | null
  buttonText: string | null
}) {
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <p className="text-base font-semibold">{title || "Your heading here"}</p>
      {body && (
        <p className="mt-1.5 text-sm whitespace-pre-line text-muted-foreground">
          {body}
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2">
        {buttonText && (
          <span className="rounded-full bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground">
            {buttonText}
          </span>
        )}
        <span className="rounded-full border px-4 py-2 text-center text-sm font-medium text-muted-foreground">
          Dismiss
        </span>
      </div>
    </div>
  )
}

/**
 * Popups over the customer dashboard: a heading, some text, an optional
 * action button (Dismiss is always there), a schedule and how often each
 * customer sees it. The Popups tab of the Announcements page.
 */
export function PopupsPanel() {
  usePageTitle("Popups")
  const toast = useToast()
  const confirm = useConfirm()
  const [items, setItems] = React.useState<Popup[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<Popup | "new" | null>(null)

  const load = React.useCallback((signal?: AbortSignal) => {
    listPopups(signal)
      .then((p) => {
        setItems(p)
        setError(null)
      })
      .catch((err) => !signal?.aborted && setError(errorMessage(err)))
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  const toggle = async (p: Popup, on: boolean) => {
    try {
      const next = await updatePopup(p.id, { is_active: on })
      setItems((all) => all?.map((x) => (x.id === p.id ? next : x)) ?? null)
      toast.success(on ? "Popup turned on" : "Popup turned off", p.title)
    } catch (err) {
      toast.error("Couldn't save", errorMessage(err))
    }
  }

  const remove = (p: Popup) =>
    confirm({
      title: `Delete "${p.title}"?`,
      description:
        "It stops showing for everyone. To keep it but stop showing it, switch it off instead.",
      confirmLabel: "Delete popup",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deletePopup(p.id)
          setItems((all) => all?.filter((x) => x.id !== p.id) ?? null)
          toast.success("Popup deleted", p.title)
        } catch (err) {
          toast.error("Couldn't delete", errorMessage(err))
          throw err
        }
      },
    })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Popups"
        description="Messages that pop up over the customer dashboard or the public landing page. You choose where, the text, an optional button, how long they run and how often each customer sees them."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add popup
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load popups">
          {error}
        </Notice>
      )}

      {items === null && !error ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : items && items.length === 0 ? (
        <Card>
          <EmptyState
            icon={MessageSquareMore}
            title="No popups yet"
            description="Add one to announce an offer, a notice or a how-to. It shows when customers open their dashboard."
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items?.map((p) => (
            <Card key={p.id} className={cn("space-y-3 p-4", !p.is_active && "opacity-70")}>
              <PopupPreview title={p.title} body={p.body} buttonText={p.button_text} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                    <Badge tone="brand">{p.frequency_label}</Badge>
                    <Badge tone="info">{p.placement_label}</Badge>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    Seen by {p.viewers} {p.viewers === 1 ? "customer" : "customers"}
                    {p.button_url && ` · button goes to ${p.button_url}`}
                    {p.starts_at && ` · from ${new Date(p.starts_at).toLocaleDateString()}`}
                    {p.ends_at && ` · until ${new Date(p.ends_at).toLocaleDateString()}`}
                  </p>
                </div>
                <Switch
                  label={`Show ${p.title}`}
                  checked={p.is_active}
                  onCheckedChange={(on) => toggle(p, on)}
                />
              </div>
              <div className="flex gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setEditing(p)}>
                  <Pencil /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-destructive"
                  onClick={() => remove(p)}
                  aria-label={`Delete ${p.title}`}
                >
                  <Trash2 />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <PopupDialog
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        editing={editing}
        nextOrder={Math.max(0, ...(items ?? []).map((p) => p.sort_order)) + 1}
        onClose={() => setEditing(null)}
        onSaved={(p, isNew) => {
          toast.success(isNew ? "Popup added" : "Popup saved", p.title)
          setEditing(null)
          load()
        }}
      />
    </div>
  )
}

function PopupDialog({
  editing,
  nextOrder,
  onClose,
  onSaved,
}: {
  editing: Popup | "new" | null
  nextOrder: number
  onClose: () => void
  onSaved: (p: Popup, isNew: boolean) => void
}) {
  const isNew = editing === "new"
  const existing = editing && editing !== "new" ? editing : null
  const start: PopupInput = existing
    ? {
        title: existing.title,
        body: existing.body,
        button_text: existing.button_text,
        button_url: existing.button_url,
        frequency: existing.frequency,
        placement: existing.placement,
        sort_order: existing.sort_order,
        is_active: existing.is_active,
        starts_at: existing.starts_at,
        ends_at: existing.ends_at,
      }
    : { ...EMPTY, sort_order: nextOrder }
  const [form, setForm] = React.useState<PopupInput>(start)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const set = <K extends keyof PopupInput>(k: K, v: PopupInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }))
  const text = (v: string) => (v.trim() === "" ? null : v)

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      const saved = isNew
        ? await createPopup(form)
        : await updatePopup((editing as Popup).id, form)
      onSaved(saved, isNew)
    } catch (err) {
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v[0]]))
        )
      if (!(err instanceof ApiError) || Object.keys(err.errors).length === 0)
        setErrors({ title: errorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={editing !== null}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? "Add popup" : "Edit popup"}
      locked={saving}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !form.title.trim()}>
            {saving && <Loader2 className="animate-spin" />}{" "}
            {isNew ? "Add popup" : "Save"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <PopupPreview title={form.title} body={form.body} buttonText={form.button_text} />
        </div>

        <Field label="Heading" error={errors.title} className="sm:col-span-2">
          <Input
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={150}
            placeholder="Fund your wallet and get started"
          />
        </Field>
        <Field label="Text (optional)" error={errors.body} className="sm:col-span-2">
          <Textarea
            value={form.body ?? ""}
            onChange={(e) => set("body", text(e.target.value))}
            rows={4}
            maxLength={2000}
          />
        </Field>
        <Field label="Button text (optional)" error={errors.button_text}>
          <Input
            value={form.button_text ?? ""}
            onChange={(e) => set("button_text", text(e.target.value))}
            maxLength={40}
            placeholder="Add funds"
          />
        </Field>
        <Field
          label="Button link"
          hint="A page in the app (/account/wallet, /boost) or a full https:// link."
          error={errors.button_url}
        >
          <Input
            value={form.button_url ?? ""}
            onChange={(e) => set("button_url", text(e.target.value))}
            placeholder="/account/wallet"
            inputMode="url"
          />
        </Field>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Customers always get a <span className="font-medium">Dismiss</span> button
          too. Leave the button empty to show Dismiss only.
        </p>

        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-medium">Where does it show?</legend>
          {PLACEMENTS.map((pl) => (
            <label
              key={pl.value}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors",
                form.placement === pl.value && "border-primary bg-primary/5"
              )}
            >
              <input
                type="radio"
                name="popup-placement"
                checked={form.placement === pl.value}
                onChange={() => set("placement", pl.value)}
                className="accent-[var(--primary)]"
              />
              <span className="font-medium">{pl.label}</span>
              <span className="text-xs text-muted-foreground">{pl.note}</span>
            </label>
          ))}
          {errors.placement && <p className="text-xs text-destructive">{errors.placement}</p>}
          {form.placement !== "dashboard" && (
            <p className="text-xs text-muted-foreground">
              On the landing page visitors have no account, so each browser remembers what it
              has shown: "Every visit" means once per browser session, and "Only once" means
              once per browser.
            </p>
          )}
        </fieldset>

        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="mb-1 text-sm font-medium">How often does each customer see it?</legend>
          {FREQUENCIES.map((f) => (
            <label
              key={f.value}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors",
                form.frequency === f.value && "border-primary bg-primary/5"
              )}
            >
              <input
                type="radio"
                name="popup-frequency"
                checked={form.frequency === f.value}
                onChange={() => set("frequency", f.value)}
                className="accent-[var(--primary)]"
              />
              <span className="font-medium">{f.label}</span>
              <span className="text-xs text-muted-foreground">{f.note}</span>
            </label>
          ))}
          {errors.frequency && <p className="text-xs text-destructive">{errors.frequency}</p>}
        </fieldset>

        <Field
          label="Show from (optional)"
          hint="Empty: straight away."
          error={errors.starts_at}
        >
          <Input
            type="datetime-local"
            value={toLocalInput(form.starts_at)}
            onChange={(e) => set("starts_at", fromLocalInput(e.target.value))}
          />
        </Field>
        <Field
          label="Stop showing after (optional)"
          hint="Empty: keeps showing until you switch it off."
          error={errors.ends_at}
        >
          <Input
            type="datetime-local"
            value={toLocalInput(form.ends_at)}
            onChange={(e) => set("ends_at", fromLocalInput(e.target.value))}
          />
        </Field>
        <Field label="Order" hint="If several are due, lower numbers show first." error={errors.sort_order}>
          <Input
            type="number"
            min={0}
            value={form.sort_order}
            onChange={(e) => set("sort_order", Math.max(0, Number(e.target.value) || 0))}
          />
        </Field>
        <div className="hidden sm:block" />

        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
          <span>
            <span className="font-medium">Turned on</span>
            <span className="block text-xs text-muted-foreground">
              Off keeps it here without showing it to anyone.
            </span>
          </span>
          <Switch
            label="Turned on"
            checked={form.is_active}
            onCheckedChange={(v) => set("is_active", v)}
          />
        </label>
      </div>
    </Modal>
  )
}
