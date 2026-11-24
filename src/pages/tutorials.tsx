import * as React from "react"
import {
  ExternalLink,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  Field,
  Input,
  Switch,
  Textarea,
} from "@/components/ui/kit"
import { Modal, useConfirm } from "@/components/ui/modal"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  createTutorial,
  deleteTutorial,
  listTutorials,
  updateTutorial,
  type Tutorial,
  type TutorialInput,
} from "@/lib/api/tutorials"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const EMPTY: TutorialInput = {
  title: "",
  description: null,
  video_url: "",
  thumbnail_url: null,
  category: null,
  icon: null,
  color: null,
  highlight: false,
  sort_order: 0,
  is_active: true,
}

/**
 * The customer Tutorials page (BitraHQ's Tutorials): how-to videos with a
 * category, an order and an optional "featured" flag. YouTube and Vimeo
 * links play inline for customers.
 */
export function TutorialsPage() {
  usePageTitle("Tutorials")
  const toast = useToast()
  const confirm = useConfirm()
  const [items, setItems] = React.useState<Tutorial[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<Tutorial | "new" | null>(null)

  const load = React.useCallback((signal?: AbortSignal) => {
    listTutorials(signal)
      .then((t) => {
        setItems(t)
        setError(null)
      })
      .catch((err) => !signal?.aborted && setError(errorMessage(err)))
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  const categories = [
    ...new Set(
      (items ?? [])
        .map((t) => t.category)
        .filter((c): c is string => Boolean(c))
    ),
  ].sort()

  const patch = async (
    t: Tutorial,
    change: Partial<TutorialInput>,
    done: string
  ) => {
    setItems(
      (all) =>
        all?.map((x) => (x.id === t.id ? { ...x, ...change } : x)) ?? null
    )
    try {
      const next = await updateTutorial(t.id, change)
      setItems((all) => all?.map((x) => (x.id === t.id ? next : x)) ?? null)
      toast.success(done, t.title)
    } catch (err) {
      toast.error("Couldn't save", errorMessage(err))
      load()
    }
  }

  const remove = (t: Tutorial) =>
    confirm({
      title: `Delete "${t.title}"?`,
      description:
        "It disappears from the Tutorials page. To keep it but hide it, switch it off instead.",
      confirmLabel: "Delete tutorial",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deleteTutorial(t.id)
          setItems((all) => all?.filter((x) => x.id !== t.id) ?? null)
          toast.success("Tutorial deleted", t.title)
        } catch (err) {
          toast.error("Couldn't delete", errorMessage(err))
          throw err
        }
      },
    })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tutorials"
        description="How-to videos on the customer Tutorials page. Featured ones show first; then by order number."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add tutorial
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load tutorials">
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
            icon={GraduationCap}
            title="No tutorials yet"
            description="Add a YouTube or Vimeo link to show customers how to fund, buy numbers, boost and more."
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items?.map((t) => (
            <Card
              key={t.id}
              className={cn("overflow-hidden", !t.is_active && "opacity-60")}
            >
              <div className="relative aspect-video bg-muted">
                {t.thumbnail_url ? (
                  <img
                    src={t.thumbnail_url}
                    alt=""
                    className="size-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div
                    className="flex size-full items-center justify-center"
                    style={t.color ? { background: `${t.color}22` } : undefined}
                  >
                    <GraduationCap className="size-10 text-muted-foreground" />
                  </div>
                )}
                <div className="absolute top-2 left-2 flex gap-1.5">
                  {t.highlight && (
                    <Badge tone="brand">
                      <Star className="size-3" /> Featured
                    </Badge>
                  )}
                  {!t.is_active && <Badge tone="neutral">Hidden</Badge>}
                </div>
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.category ?? "No category"} · order {t.sort_order}
                      {t.embed_url ? " · plays inline" : " · opens the link"}
                    </p>
                  </div>
                  <Switch
                    label={`Show ${t.title}`}
                    checked={t.is_active}
                    onCheckedChange={(on) =>
                      patch(t, { is_active: on }, on ? "Shown" : "Hidden")
                    }
                  />
                </div>
                {t.description && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {t.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(t)}
                  >
                    <Pencil /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      patch(
                        t,
                        { highlight: !t.highlight },
                        t.highlight ? "No longer featured" : "Featured"
                      )
                    }
                  >
                    <Star /> {t.highlight ? "Unfeature" : "Feature"}
                  </Button>
                  <a
                    href={t.video_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <ExternalLink className="size-3.5" /> Open
                  </a>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto text-destructive"
                    onClick={() => remove(t)}
                    aria-label={`Delete ${t.title}`}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <TutorialDialog
        key={
          editing === null ? "closed" : editing === "new" ? "new" : editing.id
        }
        editing={editing}
        categories={categories}
        nextOrder={Math.max(0, ...(items ?? []).map((t) => t.sort_order)) + 1}
        onClose={() => setEditing(null)}
        onSaved={(t, isNew) => {
          setItems((all) =>
            isNew
              ? [...(all ?? []), t]
              : (all ?? []).map((x) => (x.id === t.id ? t : x))
          )
          toast.success(isNew ? "Tutorial added" : "Tutorial saved", t.title)
          setEditing(null)
          load()
        }}
      />
    </div>
  )
}

function TutorialDialog({
  editing,
  categories,
  nextOrder,
  onClose,
  onSaved,
}: {
  editing: Tutorial | "new" | null
  categories: string[]
  nextOrder: number
  onClose: () => void
  onSaved: (t: Tutorial, isNew: boolean) => void
}) {
  const isNew = editing === "new"
  const start: TutorialInput =
    editing && editing !== "new"
      ? {
          title: editing.title,
          description: editing.description,
          video_url: editing.video_url,
          thumbnail_url: editing.custom_thumbnail_url,
          category: editing.category,
          icon: editing.icon,
          color: editing.color,
          highlight: editing.highlight,
          sort_order: editing.sort_order,
          is_active: editing.is_active,
        }
      : { ...EMPTY, sort_order: nextOrder }
  const [form, setForm] = React.useState<TutorialInput>(start)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const set = <K extends keyof TutorialInput>(k: K, v: TutorialInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }))
  const text = (v: string) => (v.trim() === "" ? null : v)

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      const saved = isNew
        ? await createTutorial(form)
        : await updateTutorial((editing as Tutorial).id, form)
      onSaved(saved, isNew)
    } catch (err) {
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(
            Object.entries(err.errors).map(([k, v]) => [k, v[0]])
          )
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
      title={isNew ? "Add tutorial" : "Edit tutorial"}
      locked={saving}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={save}
            disabled={saving || !form.title.trim() || !form.video_url.trim()}
          >
            {saving && <Loader2 className="animate-spin" />}{" "}
            {isNew ? "Add tutorial" : "Save"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" error={errors.title} className="sm:col-span-2">
          <Input
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={150}
            placeholder="How to buy a USA number"
          />
        </Field>
        <Field
          label="Video link"
          hint="YouTube or Vimeo play inside the page; other https links open in a new tab."
          error={errors.video_url}
          className="sm:col-span-2"
        >
          <Input
            value={form.video_url}
            onChange={(e) => set("video_url", e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            inputMode="url"
          />
        </Field>
        <Field
          label="Description"
          error={errors.description}
          className="sm:col-span-2"
        >
          <Textarea
            value={form.description ?? ""}
            onChange={(e) => set("description", text(e.target.value))}
            rows={3}
            maxLength={2000}
          />
        </Field>
        <Field
          label="Category"
          hint="Customers filter by it."
          error={errors.category}
        >
          <Input
            value={form.category ?? ""}
            onChange={(e) => set("category", text(e.target.value))}
            list="tutorial-categories"
            maxLength={50}
            placeholder="Numbers"
          />
          <datalist id="tutorial-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field
          label="Order"
          hint="Lower numbers show first."
          error={errors.sort_order}
        >
          <Input
            type="number"
            min={0}
            value={form.sort_order}
            onChange={(e) =>
              set("sort_order", Math.max(0, Number(e.target.value) || 0))
            }
          />
        </Field>
        <Field
          label="Thumbnail link (optional)"
          hint="Empty: YouTube's own thumbnail."
          error={errors.thumbnail_url}
          className="sm:col-span-2"
        >
          <Input
            value={form.thumbnail_url ?? ""}
            onChange={(e) => set("thumbnail_url", text(e.target.value))}
            placeholder="https://…"
            inputMode="url"
          />
        </Field>
        <Field label="Card colour (optional)" error={errors.color}>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Pick a colour"
              value={form.color ?? "#FE6303"}
              onChange={(e) => set("color", e.target.value.toUpperCase())}
              className="h-10 w-12 cursor-pointer rounded-lg border bg-transparent"
            />
            <Input
              value={form.color ?? ""}
              onChange={(e) => set("color", text(e.target.value))}
              placeholder="#FE6303"
              maxLength={7}
            />
          </div>
        </Field>
        <Field
          label="Icon (optional)"
          hint="A lucide icon name, e.g. wallet, phone, rocket."
          error={errors.icon}
        >
          <Input
            value={form.icon ?? ""}
            onChange={(e) => set("icon", text(e.target.value.toLowerCase()))}
            maxLength={50}
          />
        </Field>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
          <span>
            <span className="font-medium">Featured</span>
            <span className="block text-xs text-muted-foreground">
              Shown first and larger.
            </span>
          </span>
          <Switch
            label="Featured"
            checked={form.highlight}
            onCheckedChange={(v) => set("highlight", v)}
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
          <span>
            <span className="font-medium">Shown to customers</span>
            <span className="block text-xs text-muted-foreground">
              Off keeps it here only.
            </span>
          </span>
          <Switch
            label="Shown to customers"
            checked={form.is_active}
            onCheckedChange={(v) => set("is_active", v)}
          />
        </label>
      </div>
    </Modal>
  )
}
