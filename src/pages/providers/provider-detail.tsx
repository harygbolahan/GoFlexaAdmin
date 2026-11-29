import * as React from "react"
import { Link, useParams } from "react-router-dom"
import {
  Eraser,
  ExternalLink,
  ListOrdered,
  Loader2,
  PlugZap,
  RefreshCw,
  Save,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  Field,
  Input,
  Switch,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage, fieldErrors } from "@/lib/api/client"
import { syncListings } from "@/lib/api/accounts"
import { syncPackages, syncPlans } from "@/lib/api/catalog"
import { getSupplierBalances, type SupplierBalance } from "@/lib/api/dashboard"
import {
  catalogLink,
  clearSupplierCache,
  connectSupplierWebhook,
  getSupplierWebhook,
  keysLink,
  listAdminProviders,
  openOrdersLink,
  refreshProviderBalance,
  settingsScope,
  SERVER_COLORS,
  syncNumberCatalog,
  updateProvider,
  WEBHOOK_SLUGS,
  type AdminProvider,
  type SupplierWebhook,
} from "@/lib/api/providers"
import { verticalLabel } from "@/data/common"
import { fullDateTime, money, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { NotFoundPage } from "@/pages/errors"
import { SupplierSettings } from "@/pages/settings/settings"
import { BalanceCell, CallLogPanel } from "./providers"

export function ProviderDetailPage() {
  const { id } = useParams()
  const providerId = Number(id)
  if (!Number.isInteger(providerId) || providerId <= 0) return <NotFoundPage />
  return <ProviderDetail key={providerId} id={providerId} />
}

function ProviderDetail({ id }: { id: number }) {
  const toast = useToast()
  const confirm = useConfirm()

  const [rows, setRows] = React.useState<AdminProvider[] | null>(null)
  const [reading, setReading] = React.useState<SupplierBalance | undefined>()
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)
  const [busy, setBusy] = React.useState<
    null | "toggle" | "rentals" | "balance" | "sync" | "cache"
  >(null)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listAdminProviders(ctrl.signal)
      .then((list) => {
        setRows(list)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    getSupplierBalances(ctrl.signal)
      .then((b) => setReading(b.suppliers.find((s) => s.provider_id === id)))
      .catch(() => {
        // The balance is optional here: "Test connection" reads it directly.
      })
    return () => ctrl.abort()
  }, [id, version])

  const p = rows?.find((r) => r.id === id)
  usePageTitle(p ? `${p.slug} · Suppliers` : "Supplier")

  const replace = (next: AdminProvider) =>
    setRows((list) => list?.map((r) => (r.id === next.id ? next : r)) ?? list)

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!rows) {
    return (
      <div className="space-y-6">
        <PageHeader
          back={{ to: "/providers", label: "Suppliers" }}
          title="Supplier"
        />
        {error ? (
          <Notice tone="danger" title="Couldn't load this supplier">
            {errorMessage(error)}{" "}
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
  if (!p) return <NotFoundPage />

  const vLabel = verticalLabel(p.vertical)
  const scope = settingsScope(p)
  const catalog = catalogLink(p)

  const toggle = async (on: boolean) => {
    if (on && !p.is_configured) {
      const ok = await confirm({
        title: `Turn on ${p.slug} without keys?`,
        description:
          "Its API keys are not set, so it can't sell anything yet. Customers won't see it until the keys are saved.",
        confirmLabel: "Turn on anyway",
        tone: "warning",
      })
      if (!ok) return
    }
    if (!on) {
      const othersOn = rows.filter(
        (r) => r.vertical === p.vertical && r.id !== p.id && r.is_enabled
      ).length
      const ok = await confirm({
        title: `Turn off ${p.slug}?`,
        description: (
          <div className="space-y-2">
            <p>It stops taking new orders right away.</p>
            {p.open_orders_count > 0 && (
              <p>
                Its {p.open_orders_count} open order
                {p.open_orders_count > 1 ? "s are" : " is"} still checked with
                the supplier until they finish.
              </p>
            )}
            {othersOn === 0 && (
              <p className="font-medium text-destructive">
                It is the only {vLabel} supplier switched on, so customers can't
                buy {vLabel} until another one is turned on.
              </p>
            )}
          </div>
        ),
        confirmLabel: "Turn off",
        tone: othersOn === 0 ? "danger" : "warning",
      })
      if (!ok) return
    }
    replace({ ...p, is_enabled: on })
    setBusy("toggle")
    try {
      replace(await updateProvider(p.id, { is_enabled: on }))
      toast.success(
        on ? "Supplier turned on" : "Supplier turned off",
        `${p.slug} is ${on ? "now" : "no longer"} used for new orders.`
      )
    } catch (err) {
      replace(p)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const toggleRentals = async (on: boolean) => {
    if (!on) {
      const ok = await confirm({
        title: `Stop rentals on ${p.slug}?`,
        description:
          "Customers can no longer buy new long-term rentals from it. One-time codes stay on, and rentals already bought keep working.",
        confirmLabel: "Stop rentals",
        tone: "warning",
      })
      if (!ok) return
    }
    replace({ ...p, rentals_enabled: on })
    setBusy("rentals")
    try {
      replace(await updateProvider(p.id, { rentals_enabled: on }))
      toast.success(
        on ? "Rentals turned on" : "Rentals turned off",
        `${p.slug} ${on ? "now sells" : "no longer sells"} long-term rentals.`
      )
    } catch (err) {
      replace(p)
      toast.error("Couldn't change it", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const checkBalance = async () => {
    setBusy("balance")
    try {
      const r = await refreshProviderBalance(p.id)
      setReading(r)
      if (r.status === "unavailable") {
        toast.warning(
          "Connection failed",
          r.error ?? "The supplier did not answer."
        )
      } else {
        toast.success(
          "Connected · balance read",
          r.balance
            ? money(Number(r.balance.amount), r.balance.currency)
            : "The balance is unknown."
        )
      }
    } catch (err) {
      toast.error("Couldn't check the balance", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const clearCache = async () => {
    setBusy("cache")
    try {
      await clearSupplierCache(p.id)
      toast.success(
        "Cache cleared",
        "Prices, stock checks and the balance are read fresh next time."
      )
    } catch (err) {
      toast.error("Couldn't clear the cache", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  /** The sync that fits this supplier's service, or null when it has none here. */
  const sync: { label: string; run: () => Promise<void> } | null =
    p.vertical === "numbers"
      ? {
          label: "Sync services and prices",
          run: async () => {
            await syncNumberCatalog(p.slug)
            toast.success(
              "Sync queued",
              "Services and prices update within a minute."
            )
          },
        }
      : p.vertical === "data" && p.supports_plan_sync
        ? {
            label: "Sync data plans",
            run: async () => {
              const r = await syncPlans(p.id)
              toast.success(
                "Plans synced",
                `${r.synced} synced · ${r.created} new · ${r.deactivated} deactivated.`
              )
            },
          }
        : p.vertical === "esim"
          ? {
              label: "Sync eSIM packages",
              run: async () => {
                const row = (await syncPackages(p.id))[0]
                if (row?.status === "failed")
                  throw new Error(row.error ?? "The sync failed.")
                toast.success(
                  row?.status === "skipped" ? "Skipped" : "Packages synced",
                  row?.status === "skipped"
                    ? "Set the keys first."
                    : `${row?.synced ?? 0} synced · ${row?.created ?? 0} new.`
                )
              },
            }
          : p.vertical === "logs"
            ? {
                label: "Sync account listings",
                run: async () => {
                  const row = (await syncListings(p.id))[0]
                  if (row?.status === "failed")
                    throw new Error(row.error ?? "The sync failed.")
                  if (row?.status === "skipped")
                    toast.info("Skipped", "Set the keys first.")
                  else if (row?.status === "running")
                    toast.info("Already syncing", "It is still running.")
                  else
                    toast.success(
                      "Sync started",
                      "It runs in the background. Follow it on Verified Social Media Accounts."
                    )
                },
              }
            : null

  const runSync = async () => {
    if (!sync) return
    setBusy("sync")
    try {
      await sync.run()
      setVersion((v) => v + 1)
    } catch (err) {
      toast.error("Couldn't sync", errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const synced = Object.entries(p.meta ?? {}).filter(
    ([k, v]) => k.endsWith("_synced_at") && typeof v === "string"
  ) as [string, string][]

  const working = busy !== null

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/providers", label: "Suppliers" }}
        title={p.slug}
        description={`${vLabel} supplier. Customers see it as "${p.label}", never by its real name.`}
        meta={
          <>
            <Badge tone={p.is_enabled ? "success" : "neutral"} dot>
              {p.is_enabled ? "On" : "Off"}
            </Badge>
            <Badge tone={p.is_configured ? "success" : "warning"} dot>
              {p.is_configured ? "Keys set" : "Keys missing"}
            </Badge>
          </>
        }
        actions={
          <>
            <Button variant="outline" disabled={working} onClick={checkBalance}>
              {busy === "balance" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <PlugZap />
              )}
              Test connection
            </Button>
            <Button variant="outline" disabled={working} onClick={clearCache}>
              {busy === "cache" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Eraser />
              )}
              Clear cache
            </Button>
          </>
        }
      />

      {p.is_enabled && !p.is_configured && (
        <Notice tone="warning" title="Switched on without keys">
          It can't sell anything until its API keys are saved
          {scope ? " below." : "."}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Status" />
          <dl className="divide-y px-5 pb-2 text-sm">
            <Row label="Accepting new orders">
              <Switch
                label={`Turn ${p.slug} ${p.is_enabled ? "off" : "on"}`}
                checked={p.is_enabled}
                disabled={busy === "toggle"}
                onCheckedChange={toggle}
              />
            </Row>
            {p.supports_rentals && (
              <Row label="Long-term rentals">
                <Switch
                  label={`Turn long-term rentals ${p.rentals_enabled ? "off" : "on"} for ${p.slug}`}
                  checked={p.rentals_enabled ?? true}
                  disabled={busy === "rentals"}
                  onCheckedChange={toggleRentals}
                />
              </Row>
            )}
            <Row label="Balance">
              <div className="flex items-center gap-3">
                <BalanceCell
                  provider={p}
                  reading={reading}
                  checking={busy === "balance"}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Refresh the balance"
                  disabled={working}
                  onClick={checkBalance}
                >
                  <RefreshCw />
                </Button>
              </div>
            </Row>
            <Row label="Open orders">
              {p.open_orders_count > 0 ? (
                <Link
                  to={openOrdersLink(p)}
                  className="font-medium text-primary tabular-nums hover:underline"
                >
                  {p.open_orders_count}
                </Link>
              ) : (
                <span className="text-muted-foreground tabular-nums">0</span>
              )}
            </Row>
            <Row label="Calls in the last 24 hours">
              <span className="tabular-nums">
                {p.calls_24h ?? 0}
                {(p.failed_calls_24h ?? 0) > 0 && (
                  <span className="ml-1.5 font-medium text-destructive">
                    · {p.failed_calls_24h} failed
                  </span>
                )}
              </span>
            </Row>
            <Row label="Last call">
              <span title={p.last_call_at ? fullDateTime(p.last_call_at) : ""}>
                {p.last_call_at ? timeAgo(p.last_call_at) : "None logged"}
              </span>
            </Row>
            {synced.map(([k, v]) => (
              <Row key={k} label={syncedLabel(k)}>
                <span title={fullDateTime(v)}>{timeAgo(v)}</span>
              </Row>
            ))}
            {p.updated_at && (
              <Row label="Last changed">
                <span title={fullDateTime(p.updated_at)}>
                  {timeAgo(p.updated_at)}
                </span>
              </Row>
            )}
          </dl>
        </Card>

        <DisplayCard
          key={`${p.label}:${p.display_order}:${String(p.meta?.description ?? "")}:${String(p.meta?.color ?? "")}`}
          p={p}
          onSaved={replace}
        />
      </div>

      {WEBHOOK_SLUGS.includes(p.slug) && <WebhookCard p={p} />}

      {scope ? (
        <SupplierSettings
          group={scope.group}
          prefix={scope.prefix}
          title="API keys and settings"
          description={`Everything ${p.slug} needs to connect. Keys are write-only: only the last four characters are shown.`}
        />
      ) : (
        <Card>
          <CardHeader
            title="Panel keys and services"
            description="This supplier is an SMM panel. Its API URL, key and services are managed on the panel's own page."
          />
          <div className="px-5 pb-5">
            <Link
              to={keysLink(p)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              Open the panel <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Catalogue and orders"
          description="What this supplier sells, and what customers have bought from it."
        />
        <div className="flex flex-wrap items-center gap-2 px-5 pb-5">
          {sync && (
            <Button
              variant="outline"
              disabled={working || !p.is_configured}
              onClick={runSync}
              title={p.is_configured ? undefined : "Set the keys first"}
            >
              {busy === "sync" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RefreshCw />
              )}
              {sync.label}
            </Button>
          )}
          {catalog && p.vertical !== "boosting" && (
            <Link
              to={catalog.to}
              className={buttonVariants({ variant: "outline" })}
            >
              <ExternalLink /> {catalog.label}
            </Link>
          )}
          <Link
            to={`/orders?vertical=${p.vertical}&provider=${p.id}`}
            className={buttonVariants({ variant: "outline" })}
          >
            <ListOrdered /> View orders
          </Link>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Call log"
          description="Every call made to this supplier, newest first. Query strings and bodies are never stored."
        />
        <div className="px-5 pb-5">
          <CallLogPanel providerId={p.id} maxHeight="40vh" />
        </div>
      </Card>
    </div>
  )
}

function syncedLabel(key: string): string {
  const what = key.replace(/_synced_at$/, "").replace(/_/g, " ")
  return `Last ${what} sync`
}

function Row({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

/**
 * Where the supplier account sends its events (new SMS, renewals). The
 * account has one webhook URL: connecting points it here, and is refused
 * while another site holds it.
 */
function WebhookCard({ p }: { p: AdminProvider }) {
  const toast = useToast()
  const [state, setState] = React.useState<SupplierWebhook | null>(null)
  const [loadError, setLoadError] = React.useState<unknown>(null)
  const [working, setWorking] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getSupplierWebhook(p.id, ctrl.signal)
      .then((w) => {
        setState(w)
        setLoadError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setLoadError(err))
    return () => ctrl.abort()
  }, [p.id])

  const otherSite = Boolean(state && !state.connected && state.host)

  const connect = async () => {
    setWorking(true)
    try {
      const next = await connectSupplierWebhook(p.id)
      setState(next)
      toast.success("Webhook connected", "New SMS and renewals now reach this site within seconds.")
    } catch (err) {
      toast.error("Couldn't connect the webhook", errorMessage(err))
    } finally {
      setWorking(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Webhook"
        description="Lets the supplier tell this site the moment an SMS arrives or a rental renews. Without it, new SMS only show up on the next status check."
      />
      <div className="space-y-3 px-5 pb-5 text-sm">
        {loadError ? (
          <Notice tone="danger" title="Couldn't read the webhook">
            {errorMessage(loadError)}
          </Notice>
        ) : !state ? (
          <Loader2 className="size-5 animate-spin text-primary" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {state.connected ? (
                <Badge tone="success" dot>
                  Connected to this site
                </Badge>
              ) : otherSite ? (
                <Badge tone="warning" dot>
                  Points to {state.host}
                </Badge>
              ) : (
                <Badge tone="neutral" dot>
                  Not set
                </Badge>
              )}
              {state.connected && state.enabled === false && (
                <Badge tone="danger" dot>
                  Paused by the supplier
                </Badge>
              )}
            </div>
            {otherSite && (
              <Notice tone="warning" title="This account's webhook belongs to another site">
                The supplier account sends its events to {state.host}, and an account has only one webhook. Use a
                separate supplier account for this site (put its API key below), or clear the webhook at the supplier
                first.
              </Notice>
            )}
            {!otherSite && (!state.connected || state.enabled === false) && (
              <Button onClick={connect} disabled={working}>
                {working ? <Loader2 className="animate-spin" /> : <PlugZap />}
                {state.connected ? "Reconnect webhook" : "Connect webhook"}
              </Button>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

/**
 * The customer-facing label and the sort order, saved together. Number
 * servers also get the card text and colour users see when choosing a server.
 */
function DisplayCard({
  p,
  onSaved,
}: {
  p: AdminProvider
  onSaved: (p: AdminProvider) => void
}) {
  const toast = useToast()
  const [label, setLabel] = React.useState(p.label)
  const [order, setOrder] = React.useState(String(p.display_order))
  const isNumbers = p.vertical === "numbers"
  const savedDescription = String(p.meta?.description ?? "")
  const savedColor = String(p.meta?.color ?? "")
  const [description, setDescription] = React.useState(savedDescription)
  const [color, setColor] = React.useState(savedColor)
  const [errors, setErrors] = React.useState<{
    label?: string
    order?: string
    description?: string
  }>({})
  const [saving, setSaving] = React.useState(false)

  const trimmed = label.trim()
  const n = Number(order)
  const dirty =
    trimmed !== p.label ||
    order.trim() !== String(p.display_order) ||
    (isNumbers &&
      (description.trim() !== savedDescription || color !== savedColor))

  const save = async () => {
    const found: { label?: string; order?: string; description?: string } = {}
    if (!trimmed) found.label = "Enter the label customers will see."
    else if (trimmed.length > 40)
      found.label = "Keep it to 40 characters or fewer."
    if (!/^\d+$/.test(order.trim()) || n > 65535)
      found.order = "Use a whole number from 0 to 65535."
    if (description.trim().length > 160)
      found.description = "Keep it to 160 characters or fewer."
    setErrors(found)
    if (found.label || found.order || found.description) return

    const change: Parameters<typeof updateProvider>[1] = {}
    if (trimmed !== p.label) change.label = trimmed
    if (n !== p.display_order) change.display_order = n
    if (isNumbers && description.trim() !== savedDescription)
      change.description = description.trim()
    if (isNumbers && color !== savedColor) change.color = color || null

    setSaving(true)
    try {
      onSaved(await updateProvider(p.id, change))
      toast.success(
        "Supplier updated",
        "Customers see the new label right away."
      )
    } catch (err) {
      const fields = fieldErrors(err, {
        label: "label",
        display_order: "order",
        description: "description",
      } as const)
      if (fields) setErrors(fields)
      else
        setErrors({
          label: err instanceof ApiError ? err.message : errorMessage(err),
        })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="What customers see"
        description={
          isNumbers
            ? "The name, the line under it, its colour and where it sorts on the server list."
            : "The label and where it sorts."
        }
      />
      <div className="space-y-4 px-5 pb-5">
        <Field
          label="Customer-facing label"
          error={errors.label}
          hint='For example "Server 2". It must not name the supplier.'
        >
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            aria-invalid={Boolean(errors.label)}
            maxLength={40}
          />
        </Field>
        {isNumbers && (
          <>
            <Field
              label="Short description"
              error={errors.description}
              hint='Shown under the server name, e.g. "Fast US numbers with instant delivery". It must not name the supplier. Leave empty for none.'
            >
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={Boolean(errors.description)}
                maxLength={160}
              />
            </Field>
            <Field
              label="Card colour"
              hint="The icon colour on the server list. Orange is the default."
            >
              <div className="flex flex-wrap gap-2">
                {SERVER_COLORS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    aria-pressed={color === c.key}
                    onClick={() => setColor(c.key)}
                    className={`size-8 rounded-full ${c.swatch} ring-offset-2 ring-offset-background ${
                      color === c.key ? "ring-2 ring-foreground" : ""
                    }`}
                  />
                ))}
              </div>
            </Field>
          </>
        )}
        <Field
          label="Display order"
          error={errors.order}
          hint="Lower numbers are listed first within the service."
        >
          <Input
            inputMode="numeric"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
            aria-invalid={Boolean(errors.order)}
          />
        </Field>
        <Button disabled={!dirty || saving} onClick={save}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}
          Save
        </Button>
      </div>
    </Card>
  )
}
