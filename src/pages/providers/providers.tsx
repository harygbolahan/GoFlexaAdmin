import * as React from "react"
import {
  AlertTriangle,
  Loader2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Wallet,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  Select,
  Switch,
} from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { Modal } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { PROVIDERS, type Provider } from "@/data/catalog"
import { VERTICALS, verticalLabel, type Vertical } from "@/data/common"
import { dateTime, money } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const LOW_BALANCE_USD = 50

export function ProvidersPage() {
  usePageTitle("Suppliers")
  const toast = useToast()
  const run = useMockAction()
  const [rows, setRows] = React.useState(PROVIDERS)
  const [vertical, setVertical] = React.useState<"all" | Vertical>("all")
  const [editing, setEditing] = React.useState<Provider | null>(null)
  const [open, setOpen] = React.useState(false)

  const visible = rows.filter(
    (p) => vertical === "all" || p.vertical === vertical
  )
  const patch = (id: number, change: Partial<Provider>) =>
    setRows((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)))

  const checkBalance = async (p: Provider) => {
    await run({ loading: `Checking ${p.slug}…`, success: "Balance refreshed" })
    patch(
      p.id,
      p.balance
        ? { balance: { ...p.balance, checked_at: new Date().toISOString() } }
        : {}
    )
  }

  const lowOnes = rows.filter(
    (p) =>
      p.is_enabled &&
      p.balance?.currency === "USD" &&
      p.balance.amount < LOW_BALANCE_USD
  )

  const columns: Column<Provider>[] = [
    {
      id: "supplier",
      header: "Supplier",
      sortValue: (p) => p.slug,
      cell: (p) => (
        <div>
          <p className="font-medium">{p.slug}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {p.adapter}
          </p>
        </div>
      ),
    },
    {
      id: "vertical",
      header: "Service",
      sortValue: (p) => p.vertical,
      cell: (p) => verticalLabel(p.vertical),
    },
    {
      id: "label",
      header: "Shown to customers as",
      sortValue: (p) => p.label,
      cell: (p) => <span className="font-medium">{p.label}</span>,
    },
    {
      id: "enabled",
      header: "Enabled",
      cell: (p) => (
        <Switch
          label={`Enable ${p.slug}`}
          checked={p.is_enabled}
          onCheckedChange={(v) => {
            patch(p.id, { is_enabled: v })
            toast.success(
              v ? "Supplier enabled" : "Supplier disabled",
              `${p.slug} is ${v ? "now" : "no longer"} used for new orders.`
            )
          }}
        />
      ),
    },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      sortValue: (p) => p.balance?.amount ?? -1,
      cell: (p) => {
        if (!p.balance)
          return <span className="text-muted-foreground">Not exposed</span>
        const low =
          p.balance.currency === "USD" && p.balance.amount < LOW_BALANCE_USD
        return (
          <div>
            <p
              className={cn(
                "font-medium tabular-nums",
                low && "text-destructive"
              )}
            >
              {low && <AlertTriangle className="mr-1 inline size-3.5" />}
              {money(p.balance.amount, p.balance.currency)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {dateTime(p.balance.checked_at)}
            </p>
          </div>
        )
      },
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (p) => p.display_order,
      cell: (p) => (
        <span className="text-muted-foreground tabular-nums">
          {p.display_order}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Every provider behind the catalogue. Customers only ever see the label, never the supplier's name."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              run({
                loading: "Syncing the number catalogue…",
                success: "Number catalogue synced (4 servers)",
              })
            }
          >
            <RefreshCw /> Sync number catalogue
          </Button>
        }
      />

      {lowOnes.length > 0 && (
        <Notice
          tone="warning"
          title={`${lowOnes.length} supplier${lowOnes.length > 1 ? "s are" : " is"} running low`}
        >
          {lowOnes
            .map((p) => `${p.slug} (${money(p.balance!.amount, "USD")})`)
            .join(", ")}
          . Orders may fail once the balance runs out. Top up with the supplier.
        </Notice>
      )}

      <DataTable
        rows={visible}
        columns={columns}
        getKey={(p) => p.id}
        pageSize={15}
        initialSort={{ id: "vertical", dir: "asc" }}
        minWidth={900}
        caption="Suppliers"
        toolbar={
          <Select
            aria-label="Filter by service"
            value={vertical}
            onChange={(e) => setVertical(e.target.value as "all" | Vertical)}
            className="w-52"
          >
            <option value="all">All services</option>
            {VERTICALS.map((v) => (
              <option key={v.key} value={v.key}>
                {v.label}
              </option>
            ))}
          </Select>
        }
        actions={(p) => (
          <DropdownMenu
            triggerLabel={`Actions for ${p.slug}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem
              icon={Pencil}
              onClick={() => {
                setEditing(p)
                setOpen(true)
              }}
            >
              Edit label and order
            </MenuItem>
            <MenuItem
              icon={Wallet}
              disabled={!p.balance}
              onClick={() => checkBalance(p)}
            >
              Check balance
            </MenuItem>
          </DropdownMenu>
        )}
      />

      <EditProviderDialog
        open={open}
        onOpenChange={setOpen}
        provider={editing}
        onSave={(id, change) => {
          patch(id, change)
          toast.success(
            "Supplier updated",
            "Customers see the new label right away."
          )
        }}
      />
    </div>
  )
}

function EditProviderDialog({
  open,
  onOpenChange,
  provider,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: Provider | null
  onSave: (id: number, change: Partial<Provider>) => void
}) {
  const [label, setLabel] = React.useState("")
  const [order, setOrder] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [saving, setSaving] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open && provider) {
      setLabel(provider.label)
      setOrder(String(provider.display_order))
      setError(undefined)
      setSaving(false)
    }
  }

  const save = async () => {
    if (!provider) return
    if (!label.trim()) return setError("Enter the label customers will see.")
    const n = Number(order)
    if (!Number.isInteger(n) || n < 0)
      return setError("Order must be a whole number, 0 or more.")
    setSaving(true)
    await new Promise((r) => setTimeout(r, 600))
    onSave(provider.id, { label: label.trim(), display_order: n })
    onOpenChange(false)
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={provider ? `Edit ${provider.slug}` : "Edit supplier"}
      description="What customers see for this supplier, and where it sorts."
      size="sm"
      locked={saving}
      footer={
        <>
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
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
          label="Customer-facing label"
          error={error}
          hint='For example "Server 2". Never the real supplier name.'
        >
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            aria-invalid={Boolean(error)}
            autoFocus
          />
        </Field>
        <Field label="Display order" hint="Lower numbers are listed first.">
          <Input
            inputMode="numeric"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          />
        </Field>
        {provider && (
          <div className="flex items-center justify-between rounded-lg border p-3 text-sm">
            <span className="text-muted-foreground">Currently</span>
            <EnabledBadge enabled={provider.is_enabled} />
          </div>
        )}
      </div>
    </Modal>
  )
}
