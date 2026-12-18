import * as React from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  Eye,
  EyeOff,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  MenuSeparator,
  Select,
  Switch,
} from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import {
  DetailList,
  Notice,
  PageHeader,
  SectionCard,
  SubNav,
} from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  OverrideDialog,
  servicePrice,
  usePricingRules,
} from "@/components/pricing/override-dialog"
import { OverrideCell, overridesLink } from "@/components/pricing/override-cell"
import { useAuth } from "@/auth/auth"
import {
  ApiError,
  errorMessage,
  fieldErrors,
  type PageMeta,
} from "@/lib/api/client"
import { isOwner } from "@/lib/owner"
import {
  BULK_MAX,
  bulkHideServices,
  createPanel,
  deletePanel,
  getPanel,
  listCategories,
  listPanels,
  listServices,
  presetService,
  serviceCategory,
  serviceName,
  serviceState,
  updatePanel,
  updateService,
  type CatalogSync,
  type PanelInput,
  type ServiceFilters,
  type SmmCategory,
  type SmmPanel,
  type SmmService,
} from "@/lib/api/catalog"
import { getSupplierBalances, type SupplierBalance } from "@/lib/api/dashboard"
import {
  listFxRates,
  syncSmmPanel,
  type PickerService,
} from "@/lib/api/pricing"
import { refreshProviderBalance } from "@/lib/api/providers"
import { NotFoundPage } from "@/pages/errors"
import { fullDateTime, money, num, timeAgo, usd, usd4 } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"

const SUBNAV = [
  { to: "/boosting/panels", label: "Panels" },
  { to: "/boosting/services", label: "Services" },
]

const POLL_MS = 5000

/* ------------------------------ Sync status ------------------------------ */

function syncText(s: CatalogSync): string {
  switch (s.status) {
    case "queued":
      return "Sync queued…"
    case "failed":
      return `Sync failed ${timeAgo(s.at)}`
    case "skipped":
      return `Not synced: ${s.error ?? "no API key"}`
    case "ok":
      return `${num(s.synced ?? 0)} services, ${num(s.created ?? 0)} new${
        s.created && s.hidden_new ? " (hidden)" : ""
      }, ${num(s.deactivated ?? 0)} removed${
        s.visibility_applied ? `, ${num(s.visibility_applied)} set to ${s.hidden_new ? "hidden" : "visible"}` : ""
      }`
  }
}

function SyncStatus({
  panel,
  compact,
}: {
  panel: SmmPanel
  compact?: boolean
}) {
  const s = panel.catalog_sync
  if (!s)
    return (
      <span className="text-muted-foreground">
        {panel.catalog_synced_at
          ? `Synced ${timeAgo(panel.catalog_synced_at)}`
          : "Never synced"}
      </span>
    )
  const tone =
    s.status === "failed"
      ? "text-destructive"
      : s.status === "skipped"
        ? "text-warning"
        : "text-muted-foreground"
  return (
    <span
      className={`inline-flex items-center gap-1.5 ${tone}`}
      title={`${fullDateTime(s.at)}${s.error ? `: ${s.error}` : ""}`}
    >
      {s.status === "queued" && <Loader2 className="size-3.5 animate-spin" />}
      {s.status === "failed" && <AlertTriangle className="size-3.5" />}
      <span>
        {syncText(s)}
        {!compact && s.status === "ok" && ` · ${timeAgo(s.at)}`}
      </span>
      {!compact && s.status === "failed" && s.error && (
        <span className="text-xs">({s.error})</span>
      )}
    </span>
  )
}

/** Polls while any of the panels is waiting on a queued sync. */
function useQueuedPolling(queued: boolean, refresh: () => void) {
  React.useEffect(() => {
    if (!queued) return
    const id = window.setInterval(refresh, POLL_MS)
    return () => window.clearInterval(id)
  }, [queued, refresh])
}

/* --------------------------------- Panels --------------------------------- */

export function PanelsPage() {
  usePageTitle("Boosting panels")
  // A panel needs an API URL, and that is the owner's to set.
  const owner = isOwner(useAuth().user)
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [rows, setRows] = React.useState<SmmPanel[] | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [dialog, setDialog] = React.useState<{ panel: SmmPanel | null } | null>(
    null
  )
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})

  React.useEffect(() => {
    const ctrl = new AbortController()
    listPanels(ctrl.signal)
      .then((list) => {
        setRows(list)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [version])

  const refresh = React.useCallback(() => setVersion((v) => v + 1), [])
  useQueuedPolling(
    Boolean(rows?.some((p) => p.catalog_sync?.status === "queued")),
    refresh
  )

  const replace = (p: SmmPanel) =>
    setRows((l) => l?.map((x) => (x.id === p.id ? p : x)) ?? l)

  const sync = async (p: SmmPanel) => {
    try {
      await syncSmmPanel(p.id)
      toast.info(
        "Sync queued",
        `${p.name}'s services are being pulled. This page updates when it finishes.`
      )
      refresh()
    } catch (err) {
      toast.error("Couldn't queue the sync", errorMessage(err))
    }
  }

  const toggle = async (p: SmmPanel, on: boolean) => {
    if (!rows) return
    if (on && p.services.sellable === 0) {
      const ok = await confirm({
        title: `Turn on ${p.name} with nothing to sell?`,
        description:
          p.services.total === 0
            ? "It has no services yet. Sync its catalogue, then list the services you want to sell."
            : "None of its services are listed yet. List them on the Services page so customers can buy them.",
        confirmLabel: "Turn on anyway",
        tone: "warning",
      })
      if (!ok) return
    }
    if (!on) {
      const othersOn = rows.filter((r) => r.id !== p.id && r.is_enabled).length
      const ok = await confirm({
        title: `Turn off ${p.name}?`,
        description: (
          <div className="space-y-2">
            <p>Its services stop selling right away.</p>
            {p.open_orders_count > 0 && (
              <p>
                Its {p.open_orders_count} open order
                {p.open_orders_count > 1 ? "s are" : " is"} still checked with
                the panel until they finish.
              </p>
            )}
            {othersOn === 0 && (
              <p className="font-medium text-destructive">
                It is the only panel switched on, so customers can't buy any
                boosting until another one is turned on.
              </p>
            )}
          </div>
        ),
        confirmLabel: "Turn off",
        tone: othersOn === 0 ? "danger" : "warning",
      })
      if (!ok) return
    }
    setBusy((b) => ({ ...b, [p.id]: true }))
    replace({ ...p, is_enabled: on })
    try {
      replace(await updatePanel(p.id, { is_enabled: on }))
      toast.success(on ? `${p.name} is on` : `${p.name} is off`)
    } catch (err) {
      replace(p)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[p.id]
        return next
      })
    }
  }

  const remove = async (p: SmmPanel) => {
    const ok = await confirm({
      title: `Delete ${p.name}?`,
      description:
        "It has never taken an order, so it and its synced services are removed for good.",
      confirmLabel: "Delete panel",
      tone: "danger",
      requireText: p.name,
    })
    if (!ok) return
    try {
      await deletePanel(p.id)
      toast.success("Panel deleted", p.name)
      refresh()
    } catch (err) {
      toast.error("Couldn't delete it", errorMessage(err))
    }
  }

  const columns: Column<SmmPanel>[] = [
    {
      id: "name",
      header: "Panel",
      sortValue: (p) => p.name.toLowerCase(),
      cell: (p) => (
        <div className="min-w-0">
          <Link
            to={`/boosting/panels/${p.id}`}
            className="font-semibold text-primary hover:underline"
          >
            {p.name}
          </Link>
          <p className="max-w-64 truncate text-xs text-muted-foreground">
            {p.api_url}
            {p.currency !== "USD" ? ` · ${p.currency}` : ""}
          </p>
          {!p.api_key_set && <Badge tone="warning">No API key</Badge>}
        </div>
      ),
    },
    { id: "label", header: "Shown as", cell: (p) => p.label },
    {
      id: "services",
      header: "Selling",
      align: "right",
      sortValue: (p) => p.services.sellable,
      cell: (p) => (
        <Link
          to={`/boosting/services?panel=${p.id}`}
          className="tabular-nums hover:underline"
        >
          {num(p.services.sellable)}
          <span className="text-muted-foreground">
            {" "}
            / {num(p.services.total)}
          </span>
        </Link>
      ),
    },
    {
      id: "orders",
      header: "Open orders",
      align: "right",
      sortValue: (p) => p.open_orders_count,
      cell: (p) => (
        <Link
          to={`/orders?vertical=boosting&provider=${p.provider_id}&status=pending,active,needs_review`}
          className="tabular-nums hover:underline"
        >
          {num(p.open_orders_count)}
          <span className="text-muted-foreground">
            {" "}
            / {num(p.orders_count)}
          </span>
        </Link>
      ),
    },
    {
      id: "sync",
      header: "Catalogue",
      cell: (p) => <SyncStatus panel={p} compact />,
    },
    {
      id: "enabled",
      header: "On",
      cell: (p) => (
        <Switch
          label={`${p.is_enabled ? "Turn off" : "Turn on"} ${p.name}`}
          checked={p.is_enabled}
          disabled={Boolean(busy[p.id])}
          onCheckedChange={(on) => toggle(p, on)}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boosting"
        description="SMM panels behind the boosting catalogue. Any panel that speaks the standard SMM API can be added here."
        actions={
          owner && (
            <Button onClick={() => setDialog({ panel: null })}>
              <Plus /> Add panel
            </Button>
          )
        }
      />
      <SubNav items={SUBNAV} />
      {error && !rows ? (
        <Notice tone="danger" title="Couldn't load panels">
          {errorMessage(error)}{" "}
          <button
            type="button"
            onClick={refresh}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </Notice>
      ) : null}
      {!rows && !error ? (
        <div className="flex justify-center py-20">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      ) : rows ? (
        <DataTable
          rows={rows}
          columns={columns}
          getKey={(p) => p.id}
          minWidth={900}
          caption="SMM panels"
          empty={{
            title: "No panels yet",
            description: "Add a panel, then sync it to pull its services.",
          }}
          actions={(p) => (
            <DropdownMenu
              triggerLabel={`Actions for ${p.name}`}
              triggerClassName={buttonVariants({
                variant: "ghost",
                size: "icon-sm",
              })}
              trigger={<MoreHorizontal />}
            >
              <MenuItem
                icon={Eye}
                onClick={() => navigate(`/boosting/panels/${p.id}`)}
              >
                View panel
              </MenuItem>
              <MenuItem icon={Pencil} onClick={() => setDialog({ panel: p })}>
                Edit
              </MenuItem>
              <MenuItem
                icon={RefreshCw}
                disabled={!p.api_key_set || p.catalog_sync?.status === "queued"}
                onClick={() => sync(p)}
              >
                Sync catalogue
              </MenuItem>
              <MenuSeparator />
              {p.orders_count === 0 ? (
                <MenuItem icon={Trash2} danger onClick={() => remove(p)}>
                  Delete panel
                </MenuItem>
              ) : (
                <MenuItem icon={Trash2} disabled>
                  Has orders: switch it off instead
                </MenuItem>
              )}
            </DropdownMenu>
          )}
        />
      ) : null}
      <PanelDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onSaved={async (saved, created) => {
          if (created) {
            setRows((l) => [...(l ?? []), saved])
            const ok = await confirm({
              title: `Sync ${saved.name} now?`,
              description:
                "This pulls its services. New services arrive hidden until you list them, and the panel stays off until you turn it on.",
              confirmLabel: "Sync now",
              cancelLabel: "Later",
            })
            if (ok) sync(saved)
          } else {
            replace(saved)
            toast.success("Panel updated", saved.name)
          }
        }}
      />
    </div>
  )
}

type PanelErrors = Partial<
  Record<"name" | "url" | "key" | "currency" | "label" | "order", string>
>

function PanelDialog({
  state,
  onClose,
  onSaved,
}: {
  state: { panel: SmmPanel | null } | null
  onClose: () => void
  onSaved: (panel: SmmPanel, created: boolean) => void
}) {
  const open = state !== null
  const editing = state?.panel ?? null
  // The API URL is the owner's to set; other admins edit everything else.
  const owner = isOwner(useAuth().user)
  const [name, setName] = React.useState("")
  const [url, setUrl] = React.useState("")
  const [key, setKey] = React.useState("")
  const [clearKey, setClearKey] = React.useState(false)
  const [label, setLabel] = React.useState("")
  const [currency, setCurrency] = React.useState("USD")
  const [order, setOrder] = React.useState("")
  const [enabled, setEnabled] = React.useState(false)
  const [errors, setErrors] = React.useState<PanelErrors>({})
  const [saving, setSaving] = React.useState(false)
  const [rated, setRated] = React.useState<string[] | null>(null)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(editing?.name ?? "")
      setUrl(editing?.api_url ?? "https://")
      setKey("")
      setClearKey(false)
      setLabel(editing?.label ?? "")
      setCurrency(editing?.currency ?? "USD")
      setOrder(editing ? String(editing.display_order) : "")
      setEnabled(editing?.is_enabled ?? false)
      setErrors({})
      setSaving(false)
    }
  }

  React.useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    listFxRates(ctrl.signal)
      .then((r) => setRated(r.rates.map((x) => x.currency)))
      .catch(() => {})
    return () => ctrl.abort()
  }, [open])

  const code = currency.trim().toUpperCase()
  const noRate =
    code !== "USD" &&
    /^[A-Z]{3}$/.test(code) &&
    rated !== null &&
    !rated.includes(code)

  const save = async () => {
    const found: PanelErrors = {}
    if (!name.trim()) found.name = "Enter a name only staff will see."
    if (owner && !/^https:\/\/\S+\.\S+/.test(url.trim()))
      found.url = "Enter the full https:// API URL."
    if (!/^[A-Z]{3}$/.test(code))
      found.currency = "Use the 3-letter code, e.g. USD."
    if (label.trim().length > 40) found.label = "Keep it to 40 characters."
    if (editing && (!/^\d+$/.test(order.trim()) || Number(order) > 65535))
      found.order = "Use a whole number from 0 to 65535."
    setErrors(found)
    if (Object.keys(found).length) return

    const input: Partial<PanelInput> = {
      name: name.trim(),
      ...(owner && { api_url: url.trim() }),
      currency: code,
      is_enabled: enabled,
    }
    if (label.trim()) input.label = label.trim()
    if (key.trim()) input.api_key = key.trim()
    else if (clearKey) input.api_key = null
    if (editing) input.display_order = Number(order)

    setSaving(true)
    try {
      if (editing) {
        const change: Partial<PanelInput> = {}
        for (const [k, v] of Object.entries(input) as [
          keyof PanelInput,
          PanelInput[keyof PanelInput],
        ][]) {
          const before =
            k === "api_key"
              ? undefined
              : (editing as unknown as Record<string, unknown>)[k]
          if (k === "api_key" || before !== v)
            (change as Record<string, unknown>)[k] = v
        }
        onSaved(
          Object.keys(change).length
            ? await updatePanel(editing.id, change)
            : editing,
          false
        )
      } else {
        onSaved(await createPanel(input as PanelInput), true)
      }
      onClose()
    } catch (err) {
      setErrors(
        fieldErrors(err, {
          name: "name",
          api_url: "url",
          api_key: "key",
          currency: "currency",
          label: "label",
          display_order: "order",
        } as const) ?? { name: errorMessage(err) }
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={editing ? `Edit ${editing.name}` : "Add SMM panel"}
      description="Any panel that speaks the standard SMM API (action=services, add, status) works."
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            {editing ? "Save" : "Add panel"}
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Panel name" error={errors.name} hint="Staff only.">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(errors.name)}
              autoFocus
            />
          </Field>
          <Field
            label="Shown to customers as"
            error={errors.label}
            hint={
              editing
                ? "Must not name the panel."
                : 'Empty uses the next "Server N". Must not name the panel.'
            }
          >
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-invalid={Boolean(errors.label)}
              maxLength={40}
            />
          </Field>
        </div>
        {owner && (
          <Field label="API URL" error={errors.url}>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(errors.url)}
            />
          </Field>
        )}
        <Field
          label="API key"
          error={errors.key}
          hint={
            editing?.api_key_set
              ? `Stored (${editing.api_key_hint}). Leave empty to keep it.`
              : "Stored encrypted and never shown again."
          }
        >
          <Input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setClearKey(false)
            }}
            aria-invalid={Boolean(errors.key)}
          />
        </Field>
        {editing?.api_key_set && !key && (
          <label className="-mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={clearKey}
              onChange={(e) => setClearKey(e.target.checked)}
            />
            Remove the stored key (the panel stops syncing and selling)
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Currency"
            error={errors.currency}
            hint="What the panel prices in. Converted to USD at each sync."
          >
            <Input
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              maxLength={3}
              aria-invalid={Boolean(errors.currency)}
            />
          </Field>
          {editing && (
            <Field label="Display order" error={errors.order}>
              <Input
                inputMode="numeric"
                value={order}
                onChange={(e) => setOrder(e.target.value)}
                aria-invalid={Boolean(errors.order)}
              />
            </Field>
          )}
        </div>
        {noRate && (
          <Notice tone="warning" title={`${code} has no FX rate`}>
            Syncs fail until one is added under{" "}
            <Link
              to="/pricing/fx-rates"
              className="font-medium text-primary hover:underline"
            >
              Pricing, FX rates
            </Link>
            .
          </Notice>
        )}
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">On</p>
            <p className="text-[13px] text-muted-foreground">
              Sell its listed services to customers.
              {!editing && " New panels usually start off until reviewed."}
            </p>
          </div>
          <Switch
            label="Panel on"
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------- Panel detail ------------------------------ */

export function PanelDetailPage() {
  const { id } = useParams()
  const panelId = Number(id)
  if (!Number.isInteger(panelId) || panelId <= 0) return <NotFoundPage />
  return <PanelDetail key={panelId} id={panelId} />
}

function PanelDetail({ id }: { id: number }) {
  const toast = useToast()
  const [panel, setPanel] = React.useState<SmmPanel | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [balance, setBalance] = React.useState<SupplierBalance | null>(null)
  const [checking, setChecking] = React.useState(false)
  const [services, setServices] = React.useState<SmmService[] | null>(null)
  const [editing, setEditing] = React.useState(false)
  usePageTitle(panel?.name ?? "Panel")

  React.useEffect(() => {
    const ctrl = new AbortController()
    getPanel(id, ctrl.signal)
      .then((p) => {
        setPanel(p)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    listServices({ panel: id, per_page: 10 }, ctrl.signal)
      .then((p) => setServices(p.data))
      .catch(() => {})
    return () => ctrl.abort()
  }, [id, version])

  const providerId = panel?.provider_id
  React.useEffect(() => {
    if (!providerId) return
    const ctrl = new AbortController()
    getSupplierBalances(ctrl.signal)
      .then((b) =>
        setBalance(
          b.suppliers.find((s) => s.provider_id === providerId) ?? null
        )
      )
      .catch(() => {})
    return () => ctrl.abort()
  }, [providerId])

  const refresh = React.useCallback(() => setVersion((v) => v + 1), [])
  useQueuedPolling(panel?.catalog_sync?.status === "queued", refresh)

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!panel) {
    return (
      <div className="space-y-6">
        <PageHeader
          back={{ to: "/boosting/panels", label: "Boosting panels" }}
          title="Panel"
        />
        {error ? (
          <Notice tone="danger" title="Couldn't load the panel">
            {errorMessage(error)}
          </Notice>
        ) : (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-primary" />
          </div>
        )}
      </div>
    )
  }

  const checkBalance = async () => {
    setChecking(true)
    try {
      const reading = await refreshProviderBalance(panel.provider_id)
      setBalance(reading)
      if (reading.status === "unavailable")
        toast.error(
          "The panel didn't report a balance",
          reading.error ?? undefined
        )
    } catch (err) {
      toast.error("Couldn't check the balance", errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

  const sync = async () => {
    try {
      await syncSmmPanel(panel.id)
      toast.info("Sync queued", "This page updates when it finishes.")
      refresh()
    } catch (err) {
      toast.error("Couldn't queue the sync", errorMessage(err))
    }
  }

  const s = panel.catalog_sync

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/boosting/panels", label: "Boosting panels" }}
        title={panel.name}
        meta={<EnabledBadge enabled={panel.is_enabled} />}
        description={`Shown to customers as ${panel.label}.`}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
            <Button
              variant="outline"
              disabled={checking}
              onClick={checkBalance}
            >
              {checking ? <Loader2 className="animate-spin" /> : <Wallet />}
              Check balance
            </Button>
            <Button
              disabled={!panel.api_key_set || s?.status === "queued"}
              onClick={sync}
            >
              {s?.status === "queued" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCw />
              )}
              Sync catalogue
            </Button>
          </>
        }
      />

      {s?.status === "failed" && (
        <Notice tone="danger" title="The last sync failed">
          {s.error ?? "The panel didn't answer."} ({fullDateTime(s.at)})
        </Notice>
      )}
      {s?.status === "ok" && s.hidden_new && (s.created ?? 0) > 0 && (
        <Notice tone="info" title={`${s.created} new services are hidden`}>
          They arrived in the last sync and wait for review.{" "}
          <Link
            to={`/boosting/services?panel=${panel.id}&state=review`}
            className="font-medium text-primary hover:underline"
          >
            Review them
          </Link>
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Connection" className="lg:col-span-2">
          <DetailList
            items={[
              ["API URL", panel.api_url],
              [
                "API key",
                panel.api_key_set ? (
                  <code key="k" className="font-mono text-[12px]">
                    {panel.api_key_hint}
                  </code>
                ) : (
                  <Badge key="k" tone="warning">
                    Not set
                  </Badge>
                ),
              ],
              ["Currency", panel.currency],
              ["Last sync", <SyncStatus key="s" panel={panel} />],
              [
                "Catalogue synced",
                panel.catalog_synced_at
                  ? fullDateTime(panel.catalog_synced_at)
                  : "Never",
              ],
              [
                "Order statuses checked",
                panel.statuses_synced_at
                  ? fullDateTime(panel.statuses_synced_at)
                  : "Never",
              ],
              [
                "Added",
                panel.created_at ? fullDateTime(panel.created_at) : "—",
              ],
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Account balance"
          description="From the panel's own API."
        >
          {balance?.balance ? (
            <>
              <p
                className={`font-heading text-3xl font-semibold ${balance.status === "low" ? "text-warning" : ""}`}
              >
                {money(
                  Number(balance.balance.amount),
                  balance.balance.currency
                )}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {balance.status === "low" ? "Low. " : ""}Checked{" "}
                {timeAgo(balance.checked_at)}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {balance?.error ?? "Press “Check balance” to ask the panel."}
            </p>
          )}
          <div className="mt-4 flex gap-6 border-t pt-4 text-sm">
            <Link to={`/boosting/services?panel=${panel.id}`}>
              <p className="font-heading text-xl font-semibold">
                {num(panel.services.total)}
              </p>
              <p className="text-xs text-muted-foreground">services</p>
            </Link>
            <Link to={`/boosting/services?panel=${panel.id}&state=listed`}>
              <p className="font-heading text-xl font-semibold">
                {num(panel.services.sellable)}
              </p>
              <p className="text-xs text-muted-foreground">selling</p>
            </Link>
            <Link
              to={`/orders?vertical=boosting&provider=${panel.provider_id}`}
            >
              <p className="font-heading text-xl font-semibold">
                {num(panel.orders_count)}
              </p>
              <p className="text-xs text-muted-foreground">
                orders ({num(panel.open_orders_count)} open)
              </p>
            </Link>
          </div>
        </SectionCard>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold">Services</h2>
          <Link
            to={`/boosting/services?panel=${panel.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            Manage all {num(panel.services.total)}
          </Link>
        </div>
        <DataTable
          rows={services ?? []}
          columns={[
            {
              id: "name",
              header: "Service",
              cell: (x) => (
                <div className="min-w-0">
                  <p className="max-w-80 truncate font-medium">
                    {serviceName(x)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {serviceCategory(x)} · #{x.panel_service_id}
                  </p>
                </div>
              ),
            },
            {
              id: "rate",
              header: "Cost / 1,000",
              align: "right",
              cell: (x) => (
                <span className="tabular-nums">
                  {usd4(Number(x.rate_per_1000_usd))}
                </span>
              ),
            },
            {
              id: "state",
              header: "State",
              cell: (x) => {
                const why = serviceState(x)
                return why ? (
                  <Badge>{why}</Badge>
                ) : (
                  <Badge tone="success">Listed</Badge>
                )
              },
            },
          ]}
          getKey={(x) => x.id}
          minWidth={560}
          caption="Services from this panel"
          empty={{
            title: "No services synced",
            description: "Sync the catalogue to pull this panel's services.",
          }}
        />
      </div>

      <PanelDialog
        state={editing ? { panel } : null}
        onClose={() => setEditing(false)}
        onSaved={(saved) => {
          setPanel(saved)
          toast.success("Panel updated", saved.name)
        }}
      />
    </div>
  )
}

/* -------------------------------- Services --------------------------------- */

type StateFilter =
  "" | "listed" | "review" | "hidden" | "removed" | "unsupported"

const STATE_FILTERS: Record<
  Exclude<StateFilter, "">,
  Partial<ServiceFilters>
> = {
  listed: { sellable: true },
  review: { hidden: true, active: true, supported: true },
  hidden: { hidden: true },
  removed: { active: false },
  unsupported: { supported: false },
}

export function ServicesPage() {
  usePageTitle("Boosting services")
  const [perPage, setPerPage] = usePerPage()
  const toast = useToast()
  const navigate = useNavigate()
  const rules = usePricingRules()
  const [params, setParams] = useSearchParams()
  const panel = params.get("panel") ?? ""
  const category = params.get("category") ?? ""
  const state = (params.get("state") ?? "") as StateFilter
  const page = Number(params.get("page") ?? "1") || 1
  const [search, setSearch] = React.useState(params.get("q") ?? "")
  const q = params.get("q") ?? ""

  const [panels, setPanels] = React.useState<SmmPanel[]>([])
  const [categories, setCategories] = React.useState<SmmCategory[]>([])
  const [rows, setRows] = React.useState<SmmService[] | null>(null)
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [loadedKey, setLoadedKey] = React.useState("")
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [reviewCount, setReviewCount] = React.useState(0)
  const [selected, setSelected] = React.useState<Set<string | number>>(
    () => new Set()
  )
  const [bulkBusy, setBulkBusy] = React.useState(false)
  const [busy, setBusy] = React.useState<Record<number, boolean>>({})
  const [editing, setEditing] = React.useState<SmmService | null>(null)
  const [overrideFor, setOverrideFor] = React.useState<PickerService | null>(
    null
  )

  const setParam = React.useCallback(
    (key: string, value: string) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    const id = window.setTimeout(() => {
      if (search.trim() !== q) setParam("q", search.trim())
    }, 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  React.useEffect(() => {
    const ctrl = new AbortController()
    listPanels(ctrl.signal)
      .then(setPanels)
      .catch(() => {})
    return () => ctrl.abort()
  }, [])

  React.useEffect(() => {
    const ctrl = new AbortController()
    listCategories(panel ? Number(panel) : undefined, ctrl.signal)
      .then(setCategories)
      .catch(() => {})
    listServices(
      {
        panel: panel ? Number(panel) : undefined,
        ...STATE_FILTERS.review,
        per_page: 1,
      },
      ctrl.signal
    )
      .then((p) => setReviewCount(p.meta.total))
      .catch(() => {})
    return () => ctrl.abort()
  }, [panel, version])

  const queryKey = JSON.stringify([panel, category, state, page, q, version])
  const loading = loadedKey !== queryKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const key = JSON.stringify([panel, category, state, page, q, version])
    listServices(
      {
        panel: panel ? Number(panel) : undefined,
        category: category || undefined,
        q: q || undefined,
        ...(state ? STATE_FILTERS[state] : {}),
        page,
        per_page: perPage,
      },
      ctrl.signal
    )
      .then(({ data, meta }) => {
        setRows(data)
        setMeta(meta)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
      .finally(() => !ctrl.signal.aborted && setLoadedKey(key))
    return () => ctrl.abort()
  }, [panel, category, state, page, q, version, perPage])

  const panelById = (id: number) => panels.find((p) => p.id === id)

  const replace = (s: SmmService) =>
    setRows((l) => l?.map((x) => (x.id === s.id ? s : x)) ?? l)

  const setListed = async (s: SmmService, listed: boolean) => {
    setBusy((b) => ({ ...b, [s.id]: true }))
    replace({ ...s, hidden: !listed })
    try {
      replace(await updateService(s.id, { hidden: !listed }))
    } catch (err) {
      replace(s)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy((b) => {
        const next = { ...b }
        delete next[s.id]
        return next
      })
    }
  }

  const bulk = async (hidden: boolean) => {
    const ids = [...selected].map(Number).slice(0, BULK_MAX)
    setBulkBusy(true)
    try {
      const r = await bulkHideServices(ids, hidden)
      toast.success(
        hidden ? "Services hidden" : "Services listed",
        r.changed === ids.length
          ? `${r.changed} service${r.changed === 1 ? "" : "s"} changed.`
          : `${r.changed} changed; the other ${ids.length - r.changed} already were.`
      )
      setSelected(new Set())
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't change them", errorMessage(err))
    } finally {
      setBulkBusy(false)
    }
  }

  /** The price before any level discount, with this item's override if it has one. */
  const basePrice = (s: SmmService) => {
    if (!rules) return null
    const own =
      s.overrides.find((o) => o.is_active)
    const cost = Number(s.rate_per_1000_usd)
    if (!(cost > 0)) return null
    if (own) {
      const fake = { ...rules, markups: { ...rules.markups } }
      fake.markups["pricing.markup_boosting"] = {
        type: own.markup_type,
        value: own.markup_value,
      }
      return servicePrice(fake, "boosting", cost)
    }
    return servicePrice(rules, "boosting", cost)
  }

  const columns: Column<SmmService>[] = [
    {
      id: "name",
      header: "Service",
      cell: (s) => (
        <div className="min-w-0">
          <p className="max-w-72 truncate font-medium">{serviceName(s)}</p>
          <p className="max-w-72 truncate text-xs text-muted-foreground">
            {s.display_name ? `${s.name} · ` : ""}
            {panelById(s.panel_id)?.name ?? `Panel ${s.panel_id}`} #
            {s.panel_service_id}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: (s) => (
        <span className="block max-w-48 truncate" title={s.category}>
          {serviceCategory(s)}
        </span>
      ),
    },
    {
      id: "type",
      header: "Order type",
      cell: (s) =>
        s.order_type ? (
          <span className="capitalize">{s.order_type.replace(/_/g, " ")}</span>
        ) : (
          <Badge tone="warning">{s.panel_type || "Unsupported"}</Badge>
        ),
    },
    {
      id: "rate",
      header: "Cost / 1k",
      align: "right",
      cell: (s) => (
        <span className="tabular-nums">
          {usd4(Number(s.rate_per_1000_usd))}
        </span>
      ),
    },
    {
      id: "price",
      header: "Base price / 1k",
      align: "right",
      cell: (s) => {
        const p = basePrice(s)
        return p === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span
            className="tabular-nums"
            title="Standard price, before any level discount"
          >
            {usd(p)}
          </span>
        )
      },
    },
    {
      id: "markup",
      header: "Markup",
      cell: (s) => (
        <OverrideCell
          vertical="boosting"
          serviceKey={s.service_key}
          overrides={s.overrides}
        />
      ),
    },
    {
      id: "listed",
      header: "Listed",
      cell: (s) => {
        const why = serviceState(s)
        const blocked = !s.is_active || !s.supported
        return (
          <div className="flex items-center gap-2">
            <Switch
              label={`${s.hidden ? "List" : "Hide"} ${serviceName(s)}`}
              checked={!s.hidden}
              disabled={blocked || Boolean(busy[s.id])}
              onCheckedChange={(on) => setListed(s, on)}
            />
            {why && why !== "Hidden" && <Badge>{why}</Badge>}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boosting"
        description="Rename, recategorise, list or hide each panel service. Prices come from the markup for boosting, with optional per-service overrides."
      />
      <SubNav items={SUBNAV} />

      {reviewCount > 0 && state !== "review" && (
        <Notice
          tone="info"
          title={`${num(reviewCount)} services wait for review`}
        >
          New services from a sync arrive hidden. List the ones you want to
          sell.{" "}
          <button
            type="button"
            onClick={() => setParam("state", "review")}
            className="font-medium text-primary hover:underline"
          >
            Show them
          </button>
        </Notice>
      )}
      {error ? (
        <Notice tone="danger" title="Couldn't load services">
          {errorMessage(error)}{" "}
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </Notice>
      ) : null}

      <DataTable
        rows={rows ?? []}
        columns={columns}
        getKey={(s) => s.id}
        minWidth={1100}
        caption="Boosting services"
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p)),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1")
          },
        }}
        selection={{
          selected,
          onChange: setSelected,
          bar: () => (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => bulk(false)}
              >
                <Eye /> List
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkBusy}
                onClick={() => bulk(true)}
              >
                <EyeOff /> Hide
              </Button>
              {bulkBusy && <Loader2 className="size-4 animate-spin" />}
            </>
          ),
        }}
        empty={{
          title: "No services match",
          description:
            panel || category || state || q
              ? "Try other filters."
              : "Sync a panel to pull its services.",
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name or panel id"
            />
            <Select
              aria-label="Filter by panel"
              value={panel}
              onChange={(e) => {
                setParam("panel", e.target.value)
                setParam("category", "")
              }}
              className="w-44"
            >
              <option value="">All panels</option>
              {panels.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setParam("category", e.target.value)}
              className="w-52"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.sellable}/{c.services})
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by state"
              value={state}
              onChange={(e) => setParam("state", e.target.value)}
              className="w-48"
            >
              <option value="">Every state</option>
              <option value="listed">Selling</option>
              <option value="review">Waiting for review</option>
              <option value="hidden">Hidden</option>
              <option value="removed">Removed by panel</option>
              <option value="unsupported">Unsupported type</option>
            </Select>
          </>
        }
        actions={(s) => (
          <DropdownMenu
            triggerLabel={`Actions for ${serviceName(s)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setEditing(s)}>
              Edit
            </MenuItem>
            <MenuItem
              icon={Percent}
              onClick={() =>
                setOverrideFor(
                  presetService({
                    vertical: "boosting",
                    service_key: s.service_key,
                    name: serviceName(s),
                    detail: serviceCategory(s),
                    provider_id: panelById(s.panel_id)?.provider_id ?? 0,
                    supplier_label: panelById(s.panel_id)?.label ?? "",
                    cost_usd: s.rate_per_1000_usd,
                    unit: "per_1000",
                    is_active: s.sellable,
                    overrides: s.overrides,
                  })
                )
              }
            >
              Price override…
            </MenuItem>
            {s.overrides.length > 0 && (
              <MenuItem
                icon={ListOrdered}
                onClick={() =>
                  navigate(overridesLink("boosting", s.service_key))
                }
              >
                View its overrides
              </MenuItem>
            )}
          </DropdownMenu>
        )}
      />

      <ServiceDialog
        service={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={(s) => {
          replace(s)
          toast.success("Service updated", serviceName(s))
        }}
      />
      <OverrideDialog
        open={overrideFor !== null}
        onOpenChange={(o) => !o && setOverrideFor(null)}
        override={null}
        preset={overrideFor}
        defaultVertical="boosting"
        rules={rules}
        onSaved={(o) => {
          toast.success(
            "Override added",
            `${o.service?.name ?? o.service_key}. New quotes use it right away.`
          )
          setVersion((v) => v + 1)
        }}
      />
    </div>
  )
}

function ServiceDialog({
  service,
  categories,
  onClose,
  onSaved,
}: {
  service: SmmService | null
  categories: SmmCategory[]
  onClose: () => void
  onSaved: (s: SmmService) => void
}) {
  const [name, setName] = React.useState("")
  const [category, setCategory] = React.useState("")
  const [listed, setListed] = React.useState(true)
  const [errors, setErrors] = React.useState<{
    name?: string
    category?: string
  }>({})
  const [saving, setSaving] = React.useState(false)
  const [shown, setShown] = React.useState<SmmService | null>(null)
  if (service !== shown) {
    setShown(service)
    if (service) {
      setName(service.display_name ?? "")
      setCategory(service.display_category ?? "")
      setListed(!service.hidden)
      setErrors({})
      setSaving(false)
    }
  }
  if (!service) return null
  const blocked = !service.is_active || !service.supported

  const save = async () => {
    const change: Parameters<typeof updateService>[1] = {}
    const n = name.trim() || null
    const c = category.trim() || null
    if (n !== service.display_name) change.display_name = n
    if (c !== service.display_category) change.display_category = c
    if (!listed !== service.hidden) change.hidden = !listed
    if (!Object.keys(change).length) {
      onClose()
      return
    }
    setSaving(true)
    try {
      onSaved(await updateService(service.id, change))
      onClose()
    } catch (err) {
      setErrors(
        fieldErrors(err, {
          display_name: "name",
          display_category: "category",
        } as const) ?? { name: errorMessage(err) }
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Edit service"
      description={`${service.name} · #${service.panel_service_id}`}
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving} onClick={save}>
            {saving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Field
          label="Display name"
          error={errors.name}
          hint="Empty uses the panel's name."
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={service.name}
            maxLength={255}
          />
        </Field>
        <Field
          label="Display category"
          error={errors.category}
          hint="Empty uses the panel's category. The app groups its platform tiles by category name, so keep the platform in it (e.g. Instagram Followers)."
        >
          <Input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder={service.category}
            list="smm-categories"
            maxLength={255}
          />
        </Field>
        <datalist id="smm-categories">
          {categories.map((c) => (
            <option key={c.name} value={c.name} />
          ))}
        </datalist>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Listed</p>
            <p className="text-[13px] text-muted-foreground">
              {blocked
                ? service.is_active
                  ? "Its order type isn't supported, so it can't be sold."
                  : "The panel no longer lists it."
                : "Show it in the customer catalogue."}
            </p>
          </div>
          <Switch
            label="List service"
            checked={listed}
            disabled={blocked}
            onCheckedChange={setListed}
          />
        </div>
        <DetailList
          items={[
            ["Cost per 1,000", usd4(Number(service.rate_per_1000_usd))],
            ["Min / max", `${num(service.min)} – ${num(service.max)}`],
            [
              "Order type",
              service.order_type?.replace(/_/g, " ") ??
                `${service.panel_type} (unsupported)`,
            ],
            [
              "Refill / cancel",
              `${service.refill ? "Refill" : "No refill"} · ${service.cancel ? "Cancel" : "No cancel"}`,
            ],
            [
              "Synced",
              service.synced_at ? fullDateTime(service.synced_at) : "—",
            ],
          ]}
        />
      </div>
    </Modal>
  )
}
