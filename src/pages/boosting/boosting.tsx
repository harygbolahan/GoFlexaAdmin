import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import {
  Eye,
  Loader2,
  MoreHorizontal,
  Pencil,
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
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Modal, useConfirm } from "@/components/ui/modal"
import {
  DetailList,
  PageHeader,
  SectionCard,
  SubNav,
} from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  SMM_PANELS,
  SMM_SERVICES,
  type SmmPanel,
  type SmmService,
} from "@/data/catalog"
import { NotFoundPage } from "@/pages/errors"
import { dateTime, money, num, usd4 } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

const SUBNAV = [
  { to: "/boosting/panels", label: "Panels" },
  { to: "/boosting/services", label: "Services" },
]

/* --------------------------------- Panels --------------------------------- */

export function PanelsPage() {
  usePageTitle("Boosting panels")
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()
  const [rows, setRows] = React.useState(SMM_PANELS)
  const [dialog, setDialog] = React.useState<{ panel: SmmPanel | null } | null>(
    null
  )

  const columns: Column<SmmPanel>[] = [
    {
      id: "name",
      header: "Panel",
      sortValue: (p) => p.name.toLowerCase(),
      cell: (p) => (
        <div>
          <Link
            to={`/boosting/panels/${p.id}`}
            className="font-semibold text-primary hover:underline"
          >
            {p.name}
          </Link>
          <p className="text-xs text-muted-foreground">{p.api_url}</p>
        </div>
      ),
    },
    { id: "label", header: "Shown as", cell: (p) => p.label },
    {
      id: "services",
      header: "Services",
      align: "right",
      sortValue: (p) => p.services.total,
      cell: (p) => (
        <span className="tabular-nums">
          {num(p.services.sellable)}
          <span className="text-muted-foreground">
            {" "}
            / {num(p.services.total)}
          </span>
        </span>
      ),
    },
    {
      id: "synced",
      header: "Catalogue synced",
      sortValue: (p) => p.catalog_synced_at ?? "",
      cell: (p) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {p.catalog_synced_at ? dateTime(p.catalog_synced_at) : "Never"}
        </span>
      ),
    },
    {
      id: "enabled",
      header: "Status",
      cell: (p) => <EnabledBadge enabled={p.is_enabled} />,
    },
  ]

  const sync = async (p: SmmPanel) => {
    await run({
      loading: `Syncing ${p.name}…`,
      success: `${p.name} catalogue synced`,
    })
    setRows((l) =>
      l.map((x) =>
        x.id === p.id
          ? { ...x, catalog_synced_at: new Date().toISOString() }
          : x
      )
    )
  }

  const remove = async (p: SmmPanel) => {
    const ok = await confirm({
      title: `Delete ${p.name}?`,
      description:
        "Its services are removed from the catalogue. Existing orders keep their history.",
      confirmLabel: "Delete panel",
      tone: "danger",
      requireText: p.name,
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== p.id))
    toast.error("Panel deleted", `${p.name} was removed.`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boosting"
        description="SMM panels behind the boosting catalogue. Add a panel as data, no code needed."
        actions={
          <Button onClick={() => setDialog({ panel: null })}>
            <Plus /> Add panel
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(p) => p.id}
        minWidth={820}
        caption="SMM panels"
        empty={{
          title: "No panels yet",
          description: "Add a panel to start syncing services.",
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
            <MenuItem icon={RefreshCw} onClick={() => sync(p)}>
              Sync catalogue
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(p)}>
              Delete panel
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <PanelDialog
        state={dialog}
        onClose={() => setDialog(null)}
        onSaved={(saved) => {
          setRows((l) =>
            l.some((x) => x.id === saved.id)
              ? l.map((x) => (x.id === saved.id ? saved : x))
              : [...l, saved]
          )
          toast.success(
            dialog?.panel ? "Panel updated" : "Panel added",
            saved.name
          )
        }}
      />
    </div>
  )
}

function PanelDialog({
  state,
  onClose,
  onSaved,
}: {
  state: { panel: SmmPanel | null } | null
  onClose: () => void
  onSaved: (panel: SmmPanel) => void
}) {
  const open = state !== null
  const editing = state?.panel ?? null
  const [name, setName] = React.useState("")
  const [url, setUrl] = React.useState("")
  const [key, setKey] = React.useState("")
  const [label, setLabel] = React.useState("")
  const [enabled, setEnabled] = React.useState(true)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [saving, setSaving] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(editing?.name ?? "")
      setUrl(editing?.api_url ?? "https://")
      setKey("")
      setLabel(editing?.label ?? `Server ${SMM_PANELS.length + 1}`)
      setEnabled(editing?.is_enabled ?? true)
      setErrors({})
      setSaving(false)
    }
  }

  const save = async () => {
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = "Enter a panel name."
    if (!/^https:\/\/\S+\.\S+/.test(url))
      found.url = "Enter a full https:// API URL."
    if (!editing && !key.trim()) found.key = "Enter the panel API key."
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    await new Promise((r) => setTimeout(r, 700))
    const base: SmmPanel = editing ?? {
      id: Math.max(0, ...SMM_PANELS.map((p) => p.id)) + 1,
      provider_id: 99,
      slug: name.trim().toLowerCase().replace(/\W+/g, ""),
      name: "",
      api_url: "",
      api_key_set: false,
      api_key_hint: null,
      currency: "USD",
      label: "",
      is_enabled: true,
      display_order: SMM_PANELS.length + 1,
      services: { total: 0, sellable: 0 },
      catalog_synced_at: null,
      statuses_synced_at: null,
      created_at: new Date().toISOString(),
    }
    onSaved({
      ...base,
      name: name.trim(),
      api_url: url,
      label: label.trim() || base.label,
      is_enabled: enabled,
      api_key_set: key ? true : base.api_key_set,
      api_key_hint: key ? `••••••${key.slice(-4)}` : base.api_key_hint,
    })
    onClose()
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
          <Field label="Panel name" error={errors.name}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(errors.name)}
              autoFocus
            />
          </Field>
          <Field
            label="Shown to customers as"
            hint="Never the real panel name."
          >
            <Input value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
        </div>
        <Field label="API URL" error={errors.url}>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={Boolean(errors.url)}
          />
        </Field>
        <Field
          label="API key"
          error={errors.key}
          hint={
            editing?.api_key_set
              ? `Stored (${editing.api_key_hint}). Leave empty to keep it.`
              : "Stored encrypted. Write-only."
          }
        >
          <Input
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            aria-invalid={Boolean(errors.key)}
          />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Enabled</p>
            <p className="text-[13px] text-muted-foreground">
              Use this panel for new orders.
            </p>
          </div>
          <Switch
            label="Panel enabled"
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
  const found = id ? SMM_PANELS.find((p) => p.id === Number(id)) : undefined
  if (!found) return <NotFoundPage />
  return <PanelDetail key={found.id} initial={found} />
}

function PanelDetail({ initial }: { initial: SmmPanel }) {
  const run = useMockAction()
  const [panel, setPanel] = React.useState(initial)
  const [balance, setBalance] = React.useState<{
    amount: number
    at: string
  } | null>(null)
  usePageTitle(panel.name)
  const services = SMM_SERVICES.filter((s) => s.panel_id === panel.id)

  const columns: Column<SmmService>[] = [
    {
      id: "name",
      header: "Service",
      cell: (s) => (
        <div className="min-w-0">
          <p className="max-w-72 truncate font-medium">
            {s.display_name ?? s.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {s.category} · #{s.panel_service_id}
          </p>
        </div>
      ),
    },
    {
      id: "rate",
      header: "Cost / 1,000",
      align: "right",
      sortValue: (s) => s.rate_per_1000_usd,
      cell: (s) => (
        <span className="tabular-nums">{usd4(s.rate_per_1000_usd)}</span>
      ),
    },
    {
      id: "state",
      header: "State",
      cell: (s) =>
        !s.is_active ? (
          <Badge>Inactive</Badge>
        ) : s.hidden ? (
          <Badge>Hidden</Badge>
        ) : (
          <Badge tone="success">Listed</Badge>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/boosting/panels", label: "Boosting panels" }}
        title={panel.name}
        meta={<EnabledBadge enabled={panel.is_enabled} />}
        description={`Shown to customers as ${panel.label}.`}
        actions={
          <>
            <Button
              variant="outline"
              onClick={async () => {
                await run({
                  loading: "Asking the panel…",
                  success: "Balance refreshed",
                })
                setBalance({ amount: 312.45, at: new Date().toISOString() })
              }}
            >
              <Wallet /> Check balance
            </Button>
            <Button
              onClick={async () => {
                await run({
                  loading: "Syncing catalogue…",
                  success: "Catalogue synced",
                })
                setPanel((p) => ({
                  ...p,
                  catalog_synced_at: new Date().toISOString(),
                }))
              }}
            >
              <RefreshCw /> Sync catalogue
            </Button>
          </>
        }
      />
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
                  "Not set"
                ),
              ],
              ["Currency", panel.currency],
              [
                "Catalogue synced",
                panel.catalog_synced_at
                  ? dateTime(panel.catalog_synced_at)
                  : "Never",
              ],
              [
                "Statuses synced",
                panel.statuses_synced_at
                  ? dateTime(panel.statuses_synced_at)
                  : "Never",
              ],
              ["Added", dateTime(panel.created_at)],
            ]}
          />
        </SectionCard>
        <SectionCard
          title="Account balance"
          description="From the panel's own API."
        >
          {balance ? (
            <>
              <p className="font-heading text-3xl font-semibold">
                {money(balance.amount, panel.currency)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Checked {dateTime(balance.at)}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Press “Check balance” to ask the panel.
            </p>
          )}
          <div className="mt-4 flex gap-6 border-t pt-4 text-sm">
            <div>
              <p className="font-heading text-xl font-semibold">
                {num(panel.services.total)}
              </p>
              <p className="text-xs text-muted-foreground">services</p>
            </div>
            <div>
              <p className="font-heading text-xl font-semibold">
                {num(panel.services.sellable)}
              </p>
              <p className="text-xs text-muted-foreground">sellable</p>
            </div>
          </div>
        </SectionCard>
      </div>
      <div>
        <h2 className="mb-3 font-heading text-lg font-semibold">
          Services (sample)
        </h2>
        <DataTable
          rows={services}
          columns={columns}
          getKey={(s) => s.id}
          minWidth={560}
          caption="Services from this panel"
          empty={{
            title: "No services synced",
            description: "Sync the catalogue to pull this panel's services.",
          }}
        />
      </div>
    </div>
  )
}

/* -------------------------------- Services --------------------------------- */

export function ServicesPage() {
  usePageTitle("Boosting services")
  const toast = useToast()
  const [rows, setRows] = React.useState(SMM_SERVICES)
  const [q, setQ] = React.useState("")
  const [panel, setPanel] = React.useState("all")
  const [editing, setEditing] = React.useState<SmmService | null>(null)

  const visible = rows.filter(
    (s) =>
      (panel === "all" || s.panel_id === Number(panel)) &&
      (!q.trim() ||
        `${s.name} ${s.display_name ?? ""} ${s.category}`
          .toLowerCase()
          .includes(q.trim().toLowerCase()))
  )
  const patch = (id: number, change: Partial<SmmService>) =>
    setRows((l) => l.map((s) => (s.id === id ? { ...s, ...change } : s)))

  const columns: Column<SmmService>[] = [
    {
      id: "name",
      header: "Service",
      sortValue: (s) => (s.display_name ?? s.name).toLowerCase(),
      cell: (s) => (
        <div className="min-w-0">
          <p className="max-w-72 truncate font-medium">
            {s.display_name ?? s.name}
          </p>
          <p className="max-w-72 truncate text-xs text-muted-foreground">
            {s.display_name ? `${s.name} · ` : ""}
            {SMM_PANELS.find((p) => p.id === s.panel_id)?.name} #
            {s.panel_service_id}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      sortValue: (s) => s.category,
      cell: (s) => s.display_category ?? s.category,
    },
    {
      id: "type",
      header: "Order type",
      cell: (s) =>
        s.order_type ? (
          <span className="capitalize">{s.order_type.replace(/_/g, " ")}</span>
        ) : (
          <Badge tone="warning">Unsupported</Badge>
        ),
    },
    {
      id: "rate",
      header: "Cost / 1,000",
      align: "right",
      sortValue: (s) => s.rate_per_1000_usd,
      cell: (s) => (
        <span className="tabular-nums">{usd4(s.rate_per_1000_usd)}</span>
      ),
    },
    {
      id: "markup",
      header: "Markup",
      cell: (s) =>
        s.override ? (
          <Badge tone="brand">{s.override}</Badge>
        ) : (
          <span className="text-muted-foreground">Tier default</span>
        ),
    },
    {
      id: "active",
      header: "Active",
      cell: (s) => (
        <Switch
          label={`Activate ${s.name}`}
          checked={s.is_active}
          disabled={!s.order_type}
          onCheckedChange={(v) => patch(s.id, { is_active: v })}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Boosting"
        description="Rename, hide or switch off individual services. Prices come from tier markups, with optional per-service overrides."
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(s) => s.id}
        pageSize={10}
        minWidth={960}
        caption="Boosting services"
        empty={{ title: "No services match" }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search services"
            />
            <Select
              aria-label="Filter by panel"
              value={panel}
              onChange={(e) => setPanel(e.target.value)}
              className="w-44"
            >
              <option value="all">All panels</option>
              {SMM_PANELS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(s) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${s.name}`}
            onClick={() => setEditing(s)}
          >
            <Pencil />
          </Button>
        )}
      />

      <ServiceDialog
        service={editing}
        onClose={() => setEditing(null)}
        onSave={(id, change) => {
          patch(id, change)
          toast.success("Service updated")
        }}
      />
    </div>
  )
}

function ServiceDialog({
  service,
  onClose,
  onSave,
}: {
  service: SmmService | null
  onClose: () => void
  onSave: (id: number, change: Partial<SmmService>) => void
}) {
  const [name, setName] = React.useState("")
  const [category, setCategory] = React.useState("")
  const [hidden, setHidden] = React.useState(false)
  const [shown, setShown] = React.useState<SmmService | null>(null)
  if (service !== shown) {
    setShown(service)
    if (service) {
      setName(service.display_name ?? "")
      setCategory(service.display_category ?? "")
      setHidden(service.hidden)
    }
  }
  return (
    <Modal
      open={service !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Edit service"
      description={service?.name}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (service)
                onSave(service.id, {
                  display_name: name.trim() || null,
                  display_category: category.trim() || null,
                  hidden,
                })
              onClose()
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4 pb-2">
        <Field label="Display name" hint="Leave empty to use the panel's name.">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field
          label="Display category"
          hint="Leave empty to use the panel's category."
        >
          <Input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Hidden</p>
            <p className="text-[13px] text-muted-foreground">
              Keep it out of the customer catalogue.
            </p>
          </div>
          <Switch
            label="Hide service"
            checked={hidden}
            onCheckedChange={setHidden}
          />
        </div>
      </div>
    </Modal>
  )
}
