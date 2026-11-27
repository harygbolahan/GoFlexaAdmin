import * as React from "react"
import {
  GalleryHorizontal,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  Field,
  Input,
  Switch,
  type BadgeTone,
} from "@/components/ui/kit"
import { Modal, useConfirm } from "@/components/ui/modal"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  BANNER_IMAGE_ACCEPT,
  BANNER_IMAGE_MAX_KB,
  createBanner,
  deleteBanner,
  listBanners,
  removeBannerImage,
  updateBanner,
  uploadBannerImage,
  type Banner,
  type BannerInput,
  type BannerStatus,
} from "@/lib/api/banners"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const EMPTY: BannerInput = {
  title: "",
  link_url: null,
  sort_order: 0,
  is_active: true,
  starts_at: null,
  ends_at: null,
}

const STATUS: Record<BannerStatus, { label: string; tone: BadgeTone }> = {
  live: { label: "Live", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  expired: { label: "Ended", tone: "neutral" },
  hidden: { label: "Hidden", tone: "neutral" },
  no_picture: { label: "Needs a picture", tone: "warning" },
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

/** The banner as customers see it: the whole picture at its own shape, uncropped. */
function BannerPreview({ title, imageUrl }: { title: string; imageUrl: string | null }) {
  return imageUrl ? (
    <img src={imageUrl} alt={title} className="block h-auto w-full rounded-2xl border bg-muted" />
  ) : (
    <div className="flex aspect-[3/1] w-full flex-col items-center justify-center gap-1 rounded-2xl border bg-muted text-muted-foreground">
      <ImagePlus className="size-6" />
      <span className="text-xs">No picture yet</span>
    </div>
  )
}

/**
 * The sliding banners at the top of the customer dashboard: a headline, an
 * optional button, colours or a picture, an order, and optional dates.
 */
export function BannersPage() {
  usePageTitle("Banners")
  const toast = useToast()
  const confirm = useConfirm()
  const [items, setItems] = React.useState<Banner[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [editing, setEditing] = React.useState<Banner | "new" | null>(null)

  const load = React.useCallback((signal?: AbortSignal) => {
    listBanners(signal)
      .then((b) => {
        setItems(b)
        setError(null)
      })
      .catch((err) => !signal?.aborted && setError(errorMessage(err)))
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    load(ctrl.signal)
    return () => ctrl.abort()
  }, [load])

  const toggle = async (b: Banner, on: boolean) => {
    try {
      const next = await updateBanner(b.id, { is_active: on })
      setItems((all) => all?.map((x) => (x.id === b.id ? next : x)) ?? null)
      toast.success(on ? "Banner shown" : "Banner hidden", b.title)
    } catch (err) {
      toast.error("Couldn't save", errorMessage(err))
    }
  }

  const remove = (b: Banner) =>
    confirm({
      title: `Delete "${b.title}"?`,
      description:
        "It disappears from every customer's dashboard. To keep it but hide it, switch it off instead.",
      confirmLabel: "Delete banner",
      tone: "danger",
      onConfirm: async () => {
        try {
          await deleteBanner(b.id)
          setItems((all) => all?.filter((x) => x.id !== b.id) ?? null)
          toast.success("Banner deleted", b.title)
        } catch (err) {
          toast.error("Couldn't delete", errorMessage(err))
          throw err
        }
      },
    })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Banners"
        description="The sliding pictures at the top of the customer dashboard, shown in order number. Customers only see the ones with a picture that are on and inside their dates."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add banner
          </Button>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load banners">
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
            icon={GalleryHorizontal}
            title="No banners yet"
            description="Upload a picture to promote something, optionally linking it to a page. With none live, customers see no banner area at all."
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items?.map((b) => (
            <Card
              key={b.id}
              className={cn(
                "space-y-3 p-4",
                !b.is_active && "opacity-70"
              )}
            >
              <BannerPreview title={b.title} imageUrl={b.image_url} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS[b.status].tone}>
                      {STATUS[b.status].label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Order {b.sort_order}
                    </span>
                  </div>
                  <p className="truncate text-sm font-medium">{b.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {b.link_url ?? "No link"}
                    {b.starts_at &&
                      ` · from ${new Date(b.starts_at).toLocaleDateString()}`}
                    {b.ends_at &&
                      ` · until ${new Date(b.ends_at).toLocaleDateString()}`}
                  </p>
                </div>
                <Switch
                  label={`Show ${b.title}`}
                  checked={b.is_active}
                  onCheckedChange={(on) => toggle(b, on)}
                />
              </div>
              <div className="flex gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setEditing(b)}>
                  <Pencil /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-destructive"
                  onClick={() => remove(b)}
                  aria-label={`Delete ${b.title}`}
                >
                  <Trash2 />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <BannerDialog
        key={
          editing === null ? "closed" : editing === "new" ? "new" : editing.id
        }
        editing={editing}
        nextOrder={Math.max(0, ...(items ?? []).map((b) => b.sort_order)) + 1}
        onClose={() => setEditing(null)}
        onSaved={(b, isNew) => {
          toast.success(isNew ? "Banner added" : "Banner saved", b.title)
          setEditing(null)
          load()
        }}
      />
    </div>
  )
}

function BannerDialog({
  editing,
  nextOrder,
  onClose,
  onSaved,
}: {
  editing: Banner | "new" | null
  nextOrder: number
  onClose: () => void
  onSaved: (b: Banner, isNew: boolean) => void
}) {
  const isNew = editing === "new"
  const existing = editing && editing !== "new" ? editing : null
  const start: BannerInput = existing
    ? {
        title: existing.title,
        link_url: existing.link_url,
        sort_order: existing.sort_order,
        is_active: existing.is_active,
        starts_at: existing.starts_at,
        ends_at: existing.ends_at,
      }
    : { ...EMPTY, sort_order: nextOrder }
  const [form, setForm] = React.useState<BannerInput>(start)
  const imageUrl = existing?.image_url ?? null
  const [pendingImage, setPendingImage] = React.useState<File | null>(null)
  const [removeImage, setRemoveImage] = React.useState(false)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const set = <K extends keyof BannerInput>(k: K, v: BannerInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }))
  const text = (v: string) => (v.trim() === "" ? null : v)

  const pendingUrl = React.useMemo(
    () => (pendingImage ? URL.createObjectURL(pendingImage) : null),
    [pendingImage]
  )
  React.useEffect(
    () => () => {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl)
    },
    [pendingUrl]
  )
  const previewImage = pendingUrl ?? (removeImage ? null : imageUrl)

  const pickImage = (file: File | undefined) => {
    if (!file) return
    if (file.size > BANNER_IMAGE_MAX_KB * 1024) {
      setErrors({ image: `Pictures can be up to ${BANNER_IMAGE_MAX_KB / 1024} MB.` })
      return
    }
    setErrors({})
    setRemoveImage(false)
    setPendingImage(file)
  }

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      let saved = isNew
        ? await createBanner(form)
        : await updateBanner((editing as Banner).id, form)
      if (pendingImage) saved = await uploadBannerImage(saved.id, pendingImage)
      else if (removeImage && imageUrl) saved = await removeBannerImage(saved.id)
      onSaved(saved, isNew)
    } catch (err) {
      if (err instanceof ApiError)
        setErrors(
          Object.fromEntries(
            Object.entries(err.errors).map(([k, v]) => [
              k === "file" ? "image" : k,
              v[0],
            ])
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
      title={isNew ? "Add banner" : "Edit banner"}
      locked={saving}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !form.title.trim() || (isNew && !pendingImage)}>
            {saving && <Loader2 className="animate-spin" />}{" "}
            {isNew ? "Add banner" : "Save"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <p className="text-sm font-medium">Picture</p>
          <BannerPreview title={form.title} imageUrl={previewImage} />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
              disabled={saving}
            >
              <ImagePlus /> {previewImage ? "Replace picture" : "Upload picture"}
            </Button>
            {previewImage && !isNew && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setPendingImage(null)
                  setRemoveImage(true)
                }}
              >
                <X /> Remove
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={BANNER_IMAGE_ACCEPT}
              className="hidden"
              onChange={(e) => {
                pickImage(e.target.files?.[0])
                e.target.value = ""
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Shown whole, never cropped, so its shape sets the height: 1200 × 400 px
            (3 : 1) gives a short, wide banner. PNG, JPG or WebP up to{" "}
            {BANNER_IMAGE_MAX_KB / 1024} MB.
          </p>
          {errors.image && (
            <p className="text-xs text-destructive">{errors.image}</p>
          )}
        </div>

        <Field
          label="Name"
          hint="Only for you to tell banners apart. Also read aloud by screen readers."
          error={errors.title}
          className="sm:col-span-2"
        >
          <Input
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={120}
            placeholder="Gifting launch"
          />
        </Field>
        <Field
          label="Link (optional)"
          hint="Where a tap goes: a page in the app (/sms-service, /boost, /account/wallet) or a full https:// link. Empty: the banner isn't clickable."
          error={errors.link_url}
          className="sm:col-span-2"
        >
          <Input
            value={form.link_url ?? ""}
            onChange={(e) => set("link_url", text(e.target.value))}
            placeholder="/sms-service"
            inputMode="url"
          />
        </Field>
        <Field label="Order" hint="Lower numbers slide first." error={errors.sort_order}>
          <Input
            type="number"
            min={0}
            value={form.sort_order}
            onChange={(e) =>
              set("sort_order", Math.max(0, Number(e.target.value) || 0))
            }
          />
        </Field>
        <div className="hidden sm:block" />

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
          label="Hide after (optional)"
          hint="Empty: until you switch it off."
          error={errors.ends_at}
        >
          <Input
            type="datetime-local"
            value={toLocalInput(form.ends_at)}
            onChange={(e) => set("ends_at", fromLocalInput(e.target.value))}
          />
        </Field>

        <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm sm:col-span-2">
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
