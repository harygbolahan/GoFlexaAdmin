import * as React from "react"
import {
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
  MenuItem,
  MenuSeparator,
  Select,
  Switch,
} from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import {
  FormDialog,
  type FormFieldDef,
  type FormValues,
} from "@/components/ui/form-dialog"
import { useConfirm } from "@/components/ui/modal"
import { PageHeader, SubNav } from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  DATA_MAPPINGS,
  DATA_NETWORKS,
  DATA_PLANS,
  PROVIDERS,
  providerById,
  type DataMapping,
  type DataNetwork,
  type DataPlan,
} from "@/data/catalog"
import { dataSize, money } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

const SUBNAV = [
  { to: "/data/plans", label: "Plans" },
  { to: "/data/networks", label: "Networks" },
  { to: "/data/mappings", label: "Supplier mappings" },
]

const dataProviders = PROVIDERS.filter((p) => p.vertical === "data")
const networkName = (id: number) =>
  DATA_NETWORKS.find((n) => n.id === id)?.name ?? `#${id}`

/* ---------------------------------- Plans ---------------------------------- */

export function DataPlansPage() {
  usePageTitle("Data plans")
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()
  const [rows, setRows] = React.useState(DATA_PLANS)
  const [q, setQ] = React.useState("")
  const [network, setNetwork] = React.useState("all")
  const [dialog, setDialog] = React.useState<{ plan: DataPlan | null } | null>(
    null
  )

  const visible = rows.filter(
    (p) =>
      (network === "all" || p.network_id === Number(network)) &&
      (!q.trim() ||
        `${p.name} ${p.display_name ?? ""}`
          .toLowerCase()
          .includes(q.trim().toLowerCase()))
  )

  const fields: FormFieldDef[] = [
    { name: "name", label: "Name", required: true },
    {
      name: "display_name",
      label: "Display name",
      hint: "Optional. Shown instead of the name.",
      half: true,
    },
    {
      name: "network_id",
      label: "Network",
      type: "select",
      half: true,
      options: DATA_NETWORKS.map((n) => ({
        value: String(n.id),
        label: n.name,
      })),
    },
    {
      name: "provider_id",
      label: "Supplier",
      type: "select",
      half: true,
      options: dataProviders.map((p) => ({
        value: String(p.id),
        label: p.slug,
      })),
    },
    {
      name: "provider_plan_id",
      label: "Supplier plan ID",
      required: true,
      half: true,
    },
    {
      name: "plan_type",
      label: "Plan type",
      half: true,
      placeholder: "SME, GIFTING…",
    },
    { name: "size_mb", label: "Size (MB)", type: "number", min: 1, half: true },
    {
      name: "validity_days",
      label: "Validity (days)",
      type: "number",
      min: 1,
      half: true,
    },
    {
      name: "cost_ngn",
      label: "Cost (NGN)",
      type: "number",
      min: 0.01,
      required: true,
      half: true,
      hint: "Sold in USD at the NGN rate plus markup.",
    },
    {
      name: "is_active",
      label: "Active",
      type: "switch",
      hint: "Offer this plan to customers.",
    },
  ]

  const initial = (p: DataPlan | null): FormValues => ({
    name: p?.name ?? "",
    display_name: p?.display_name ?? "",
    network_id: String(p?.network_id ?? DATA_NETWORKS[0].id),
    provider_id: String(p?.provider_id ?? dataProviders[0].id),
    provider_plan_id: p?.provider_plan_id ?? "",
    plan_type: p?.plan_type ?? "",
    size_mb: p?.size_mb?.toString() ?? "",
    validity_days: p?.validity_days?.toString() ?? "",
    cost_ngn: p?.cost_ngn.toString() ?? "",
    is_active: p?.is_active ?? true,
  })

  const save = (editing: DataPlan | null, v: FormValues) => {
    const next: DataPlan = {
      id: editing?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
      network_id: Number(v.network_id),
      provider_id: Number(v.provider_id),
      provider_plan_id: String(v.provider_plan_id),
      name: String(v.name),
      display_name: String(v.display_name) || null,
      plan_type: String(v.plan_type) || null,
      size_mb: v.size_mb ? Number(v.size_mb) : null,
      validity_days: v.validity_days ? Number(v.validity_days) : null,
      cost_ngn: Number(v.cost_ngn),
      is_active: v.is_active === true,
      source: editing?.source ?? "manual",
      display_order: editing?.display_order ?? rows.length + 1,
      synced_at: editing?.synced_at ?? null,
    }
    setRows((l) =>
      editing ? l.map((p) => (p.id === editing.id ? next : p)) : [...l, next]
    )
    toast.success(
      editing ? "Plan updated" : "Plan added",
      next.display_name ?? next.name
    )
  }

  const remove = async (p: DataPlan) => {
    const ok = await confirm({
      title: `Delete ${p.display_name ?? p.name}?`,
      description:
        "Past orders keep their history. Customers can no longer buy this plan.",
      confirmLabel: "Delete plan",
      tone: "danger",
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== p.id))
    toast.error("Plan deleted", p.display_name ?? p.name)
  }

  const columns: Column<DataPlan>[] = [
    {
      id: "name",
      header: "Plan",
      sortValue: (p) => (p.display_name ?? p.name).toLowerCase(),
      cell: (p) => (
        <div className="min-w-0">
          <p className="max-w-64 truncate font-medium">
            {p.display_name ?? p.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {providerById(p.provider_id)?.slug} · {p.provider_plan_id}
            {p.source === "manual" && " · added by hand"}
          </p>
        </div>
      ),
    },
    {
      id: "network",
      header: "Network",
      sortValue: (p) => networkName(p.network_id),
      cell: (p) => networkName(p.network_id),
    },
    {
      id: "size",
      header: "Size / validity",
      sortValue: (p) => p.size_mb ?? 0,
      cell: (p) => (
        <span className="whitespace-nowrap">
          {p.size_mb ? dataSize(p.size_mb) : "—"}
          <span className="text-muted-foreground">
            {" "}
            · {p.validity_days ? `${p.validity_days}d` : "—"}
          </span>
        </span>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      sortValue: (p) => p.cost_ngn,
      cell: (p) => (
        <span className="tabular-nums">{money(p.cost_ngn, "NGN")}</span>
      ),
    },
    {
      id: "active",
      header: "Active",
      cell: (p) => (
        <Switch
          label={`Activate ${p.name}`}
          checked={p.is_active}
          onCheckedChange={(v) =>
            setRows((l) =>
              l.map((x) => (x.id === p.id ? { ...x, is_active: v } : x))
            )
          }
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="Nigeria-only data bundles. Cost is in NGN, converted to USD with the NGN rate from Pricing."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                run({
                  loading: "Checking supplier balances…",
                  success: "Vicom ₦412,500 · Msorg ₦98,200",
                })
              }
            >
              <Wallet /> Check balances
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                run({
                  loading: "Pulling plans from suppliers…",
                  success: "Plans synced (3 new, 9 updated)",
                })
              }
            >
              <RefreshCw /> Sync plans
            </Button>
            <Button onClick={() => setDialog({ plan: null })}>
              <Plus /> Add plan
            </Button>
          </>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(p) => p.id}
        minWidth={860}
        caption="Data plans"
        initialSort={{ id: "network", dir: "asc" }}
        empty={{ title: "No plans match" }}
        toolbar={
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search plans" />
            <Select
              aria-label="Filter by network"
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
              className="w-40"
            >
              <option value="all">All networks</option>
              {DATA_NETWORKS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(p) => (
          <DropdownMenu
            triggerLabel={`Actions for ${p.name}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ plan: p })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(p)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog?.plan ? "Edit plan" : "Add plan"}
        description={
          dialog?.plan
            ? dialog.plan.name
            : "A plan you sell that a supplier fulfils."
        }
        fields={fields}
        initial={initial(dialog?.plan ?? null)}
        size="lg"
        onSubmit={(v) => save(dialog?.plan ?? null, v)}
      />
    </div>
  )
}

/* -------------------------------- Networks --------------------------------- */

export function DataNetworksPage() {
  usePageTitle("Data networks")
  const toast = useToast()
  const confirm = useConfirm()
  const [rows, setRows] = React.useState(DATA_NETWORKS)
  const [dialog, setDialog] = React.useState<{
    network: DataNetwork | null
  } | null>(null)

  const fields: FormFieldDef[] = [
    { name: "name", label: "Name", required: true, half: true },
    {
      name: "code",
      label: "Code",
      type: "select",
      half: true,
      options: ["mtn", "airtel", "glo", "9mobile"].map((c) => ({
        value: c,
        label: c,
      })),
    },
    {
      name: "prefixes",
      label: "Number prefixes",
      type: "textarea",
      hint: "Comma separated, e.g. 0803, 0806. Used to check a number matches the network.",
      placeholder: "0803, 0806, 0703",
    },
    {
      name: "display_order",
      label: "Display order",
      type: "number",
      min: 0,
      half: true,
    },
    {
      name: "is_active",
      label: "Active",
      type: "switch",
      hint: "Show this network to customers.",
    },
  ]

  const remove = async (n: DataNetwork) => {
    const ok = await confirm({
      title: `Delete ${n.name}?`,
      description:
        "Its plans and supplier mappings stop working until reassigned.",
      confirmLabel: "Delete network",
      tone: "danger",
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== n.id))
    toast.error("Network deleted", n.name)
  }

  const columns: Column<DataNetwork>[] = [
    {
      id: "name",
      header: "Network",
      sortValue: (n) => n.name,
      cell: (n) => <span className="font-medium">{n.name}</span>,
    },
    {
      id: "code",
      header: "Code",
      cell: (n) => <code className="font-mono text-[12px]">{n.code}</code>,
    },
    {
      id: "prefixes",
      header: "Prefixes",
      cell: (n) => (
        <div className="flex max-w-80 flex-wrap gap-1">
          {n.prefixes.slice(0, 6).map((p) => (
            <Badge key={p}>{p}</Badge>
          ))}
          {n.prefixes.length > 6 && <Badge>+{n.prefixes.length - 6}</Badge>}
        </div>
      ),
    },
    {
      id: "plans",
      header: "Plans",
      align: "right",
      cell: (n) => DATA_PLANS.filter((p) => p.network_id === n.id).length,
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (n) => n.display_order,
      cell: (n) => n.display_order,
    },
    {
      id: "status",
      header: "Status",
      cell: (n) => <EnabledBadge enabled={n.is_active} />,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="The networks customers can buy data for."
        actions={
          <Button onClick={() => setDialog({ network: null })}>
            <Plus /> Add network
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(n) => n.id}
        initialSort={{ id: "order", dir: "asc" }}
        minWidth={780}
        caption="Data networks"
        actions={(n) => (
          <DropdownMenu
            triggerLabel={`Actions for ${n.name}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ network: n })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(n)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog?.network ? "Edit network" : "Add network"}
        fields={fields}
        initial={{
          name: dialog?.network?.name ?? "",
          code: dialog?.network?.code ?? "mtn",
          prefixes: dialog?.network?.prefixes.join(", ") ?? "",
          display_order: String(
            dialog?.network?.display_order ?? rows.length + 1
          ),
          is_active: dialog?.network?.is_active ?? true,
        }}
        onSubmit={(v) => {
          const editing = dialog?.network ?? null
          const next: DataNetwork = {
            id: editing?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
            name: String(v.name),
            code: v.code as DataNetwork["code"],
            prefixes: String(v.prefixes)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            display_order: Number(v.display_order) || 0,
            is_active: v.is_active === true,
          }
          setRows((l) =>
            editing
              ? l.map((n) => (n.id === editing.id ? next : n))
              : [...l, next]
          )
          toast.success(
            editing ? "Network updated" : "Network added",
            next.name
          )
        }}
      />
    </div>
  )
}

/* -------------------------------- Mappings --------------------------------- */

export function DataMappingsPage() {
  usePageTitle("Data supplier mappings")
  const toast = useToast()
  const confirm = useConfirm()
  const [rows, setRows] = React.useState(DATA_MAPPINGS)
  const [dialog, setDialog] = React.useState<{
    mapping: DataMapping | null
  } | null>(null)

  const fields: FormFieldDef[] = [
    {
      name: "network_id",
      label: "Our network",
      type: "select",
      half: true,
      options: DATA_NETWORKS.map((n) => ({
        value: String(n.id),
        label: n.name,
      })),
    },
    {
      name: "provider_id",
      label: "Supplier",
      type: "select",
      half: true,
      options: dataProviders.map((p) => ({
        value: String(p.id),
        label: p.slug,
      })),
    },
    {
      name: "provider_network_id",
      label: "Supplier's network ID",
      required: true,
      hint: "What this supplier calls the network, e.g. 1 or MTN.",
    },
  ]

  const remove = async (m: DataMapping) => {
    const ok = await confirm({
      title: "Delete this mapping?",
      description: `${networkName(m.network_id)} will no longer route through ${providerById(m.provider_id)?.slug}.`,
      confirmLabel: "Delete mapping",
      tone: "danger",
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== m.id))
    toast.error("Mapping deleted")
  }

  const columns: Column<DataMapping>[] = [
    {
      id: "network",
      header: "Our network",
      sortValue: (m) => networkName(m.network_id),
      cell: (m) => (
        <span className="font-medium">{networkName(m.network_id)}</span>
      ),
    },
    {
      id: "provider",
      header: "Supplier",
      sortValue: (m) => providerById(m.provider_id)?.slug ?? "",
      cell: (m) => providerById(m.provider_id)?.slug,
    },
    {
      id: "ref",
      header: "Supplier's network ID",
      cell: (m) => (
        <code className="font-mono text-[12px]">{m.provider_network_id}</code>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data"
        description="How each network is named by each supplier, so orders reach the right line."
        actions={
          <Button onClick={() => setDialog({ mapping: null })}>
            <Plus /> Add mapping
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(m) => m.id}
        initialSort={{ id: "network", dir: "asc" }}
        minWidth={560}
        caption="Supplier mappings"
        actions={(m) => (
          <DropdownMenu
            triggerLabel="Mapping actions"
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ mapping: m })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(m)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog?.mapping ? "Edit mapping" : "Add mapping"}
        size="sm"
        fields={fields}
        initial={{
          network_id: String(
            dialog?.mapping?.network_id ?? DATA_NETWORKS[0].id
          ),
          provider_id: String(
            dialog?.mapping?.provider_id ?? dataProviders[0].id
          ),
          provider_network_id: dialog?.mapping?.provider_network_id ?? "",
        }}
        onSubmit={(v) => {
          const editing = dialog?.mapping ?? null
          const next: DataMapping = {
            id: editing?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
            network_id: Number(v.network_id),
            provider_id: Number(v.provider_id),
            provider_network_id: String(v.provider_network_id),
          }
          setRows((l) =>
            editing
              ? l.map((m) => (m.id === editing.id ? next : m))
              : [...l, next]
          )
          toast.success(editing ? "Mapping updated" : "Mapping added")
        }}
      />
    </div>
  )
}
