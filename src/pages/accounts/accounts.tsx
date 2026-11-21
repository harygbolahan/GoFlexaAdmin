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
import { FormDialog, type FormFieldDef } from "@/components/ui/form-dialog"
import { useConfirm } from "@/components/ui/modal"
import { Notice, PageHeader, SubNav } from "@/components/ui/page"
import { EnabledBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import {
  ACCOUNT_CATEGORIES,
  ACCOUNT_LISTINGS,
  PROVIDERS,
  SUPPLIER_CATEGORIES,
  categoryById,
  providerById,
  type AccountCategory,
  type AccountListing,
  type SupplierCategory,
} from "@/data/catalog"
import { usd4 } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const SUBNAV = [
  { to: "/accounts/listings", label: "Listings" },
  { to: "/accounts/categories", label: "Categories" },
  { to: "/accounts/category-mappings", label: "Supplier categories" },
]

const accountProviders = PROVIDERS.filter((p) => p.vertical === "logs")

/* -------------------------------- Listings --------------------------------- */

export function ListingsPage() {
  usePageTitle("Account listings")
  const toast = useToast()
  const run = useMockAction()
  const [rows, setRows] = React.useState(ACCOUNT_LISTINGS)
  const [q, setQ] = React.useState("")
  const [category, setCategory] = React.useState("all")
  const [supplier, setSupplier] = React.useState("all")
  const [editing, setEditing] = React.useState<AccountListing | null>(null)

  const visible = rows.filter(
    (l) =>
      (category === "all" ||
        String(l.account_category_id ?? "none") === category) &&
      (supplier === "all" || l.provider_id === Number(supplier)) &&
      (!q.trim() ||
        `${l.title} ${l.display_title ?? ""}`
          .toLowerCase()
          .includes(q.trim().toLowerCase()))
  )
  const patch = (id: number, change: Partial<AccountListing>) =>
    setRows((l) => l.map((x) => (x.id === id ? { ...x, ...change } : x)))

  const unmapped = rows.filter((l) => l.account_category_id === null).length

  const columns: Column<AccountListing>[] = [
    {
      id: "title",
      header: "Listing",
      sortValue: (l) => (l.display_title ?? l.title).toLowerCase(),
      cell: (l) => (
        <div className="min-w-0">
          <p className="max-w-72 truncate font-medium">
            {l.display_title ?? l.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {providerById(l.provider_id)?.slug} · {l.supplier_listing_id}
            {!l.is_instant && " · manual delivery"}
          </p>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      sortValue: (l) => categoryById(l.account_category_id)?.name ?? "~",
      cell: (l) => {
        const c = categoryById(l.account_category_id)
        return c ? c.name : <Badge tone="warning">Unmapped</Badge>
      },
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      sortValue: (l) => l.cost_usd,
      cell: (l) => <span className="tabular-nums">{usd4(l.cost_usd)}</span>,
    },
    {
      id: "stock",
      header: "Stock",
      align: "right",
      sortValue: (l) => l.stock,
      cell: (l) => (
        <span
          className={cn(
            "tabular-nums",
            l.stock === 0
              ? "text-destructive"
              : l.stock < 10
                ? "text-warning"
                : ""
          )}
        >
          {l.stock}
        </span>
      ),
    },
    {
      id: "warranty",
      header: "Warranty",
      align: "right",
      cell: (l) => (
        <span className="text-muted-foreground tabular-nums">
          {l.warranty_hours}h
        </span>
      ),
    },
    {
      id: "listed",
      header: "Listed",
      cell: (l) => (
        <Switch
          label={`List ${l.title}`}
          checked={l.is_active && !l.hidden}
          onCheckedChange={(v) => patch(l.id, { is_active: true, hidden: !v })}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logs & accounts"
        description="Stock from three suppliers, resold with your markup. New listings stay hidden until you publish them."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() =>
                run({
                  loading: "Checking supplier balances…",
                  success: "A $205.90 · B $36.00 · C $120.00",
                })
              }
            >
              <Wallet /> Check balances
            </Button>
            <Button
              onClick={() =>
                run({
                  loading: "Syncing supplier stock…",
                  success: "Stock synced (5 new listings, hidden)",
                })
              }
            >
              <RefreshCw /> Sync stock
            </Button>
          </>
        }
      />
      <SubNav items={SUBNAV} />
      {unmapped > 0 && (
        <Notice tone="warning" title={`${unmapped} listings have no category`}>
          Map their supplier category under “Supplier categories”, or assign one
          by hand, so customers can find them.
        </Notice>
      )}
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(l) => l.id}
        minWidth={940}
        caption="Account listings"
        empty={{ title: "No listings match" }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search listings"
            />
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-48"
            >
              <option value="all">All categories</option>
              {ACCOUNT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="none">Unmapped</option>
            </Select>
            <Select
              aria-label="Filter by supplier"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="w-44"
            >
              <option value="all">All suppliers</option>
              {accountProviders.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.slug}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(l) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${l.title}`}
            onClick={() => setEditing(l)}
          >
            <Pencil />
          </Button>
        )}
      />
      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit listing"
        description={editing?.title}
        fields={[
          {
            name: "display_title",
            label: "Display title",
            hint: "Leave empty to use the supplier's title.",
          },
          {
            name: "account_category_id",
            label: "Category",
            type: "select",
            half: true,
            options: [
              { value: "", label: "None" },
              ...ACCOUNT_CATEGORIES.map((c) => ({
                value: String(c.id),
                label: c.name,
              })),
            ],
          },
          {
            name: "warranty_hours",
            label: "Warranty (hours)",
            type: "number",
            min: 0,
            half: true,
          },
          {
            name: "hidden",
            label: "Hidden",
            type: "switch",
            hint: "Keep it out of the customer catalogue.",
          },
          {
            name: "is_active",
            label: "Active",
            type: "switch",
            hint: "Allow purchases.",
          },
        ]}
        initial={{
          display_title: editing?.display_title ?? "",
          account_category_id: editing?.account_category_id
            ? String(editing.account_category_id)
            : "",
          warranty_hours: String(editing?.warranty_hours ?? 24),
          hidden: editing?.hidden ?? false,
          is_active: editing?.is_active ?? true,
        }}
        onSubmit={(v) => {
          if (!editing) return
          patch(editing.id, {
            display_title: String(v.display_title).trim() || null,
            account_category_id: v.account_category_id
              ? Number(v.account_category_id)
              : null,
            warranty_hours: Number(v.warranty_hours),
            hidden: v.hidden === true,
            is_active: v.is_active === true,
          })
          toast.success("Listing updated")
        }}
      />
    </div>
  )
}

/* ------------------------------- Categories -------------------------------- */

export function AccountCategoriesPage() {
  usePageTitle("Account categories")
  const toast = useToast()
  const confirm = useConfirm()
  const [rows, setRows] = React.useState(ACCOUNT_CATEGORIES)
  const [dialog, setDialog] = React.useState<{
    category: AccountCategory | null
  } | null>(null)

  const fields: FormFieldDef[] = [
    { name: "name", label: "Name", required: true, half: true },
    {
      name: "slug",
      label: "Slug",
      hint: "Used in links. Letters, numbers and dashes.",
      half: true,
    },
    { name: "icon", label: "Icon", half: true, placeholder: "facebook" },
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
      hint: "Show this category to customers.",
    },
  ]

  const remove = async (c: AccountCategory) => {
    const ok = await confirm({
      title: `Delete ${c.name}?`,
      description:
        c.listings > 0
          ? `${c.listings} listings lose their category and become unmapped.`
          : "No listings use it.",
      confirmLabel: "Delete category",
      tone: "danger",
    })
    if (!ok) return
    setRows((l) => l.filter((x) => x.id !== c.id))
    toast.error("Category deleted", c.name)
  }

  const columns: Column<AccountCategory>[] = [
    {
      id: "name",
      header: "Category",
      sortValue: (c) => c.name,
      cell: (c) => <span className="font-medium">{c.name}</span>,
    },
    {
      id: "slug",
      header: "Slug",
      cell: (c) => <code className="font-mono text-[12px]">{c.slug}</code>,
    },
    {
      id: "listings",
      header: "Listings",
      align: "right",
      sortValue: (c) => c.listings,
      cell: (c) => c.listings,
    },
    {
      id: "order",
      header: "Order",
      align: "right",
      sortValue: (c) => c.display_order,
      cell: (c) => c.display_order,
    },
    {
      id: "status",
      header: "Status",
      cell: (c) => <EnabledBadge enabled={c.is_active} />,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logs & accounts"
        description="The categories customers browse. Supplier listings are mapped into these."
        actions={
          <Button onClick={() => setDialog({ category: null })}>
            <Plus /> Add category
          </Button>
        }
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(c) => c.id}
        initialSort={{ id: "order", dir: "asc" }}
        minWidth={640}
        caption="Account categories"
        actions={(c) => (
          <DropdownMenu
            triggerLabel={`Actions for ${c.name}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Pencil} onClick={() => setDialog({ category: c })}>
              Edit
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => remove(c)}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      />
      <FormDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog?.category ? "Edit category" : "Add category"}
        fields={fields}
        initial={{
          name: dialog?.category?.name ?? "",
          slug: dialog?.category?.slug ?? "",
          icon: dialog?.category?.icon ?? "",
          display_order: String(
            dialog?.category?.display_order ?? rows.length + 1
          ),
          is_active: dialog?.category?.is_active ?? true,
        }}
        onSubmit={(v) => {
          const editing = dialog?.category ?? null
          const name = String(v.name)
          const next: AccountCategory = {
            id: editing?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
            name,
            slug:
              String(v.slug).trim() || name.toLowerCase().replace(/\W+/g, "-"),
            icon: String(v.icon) || null,
            display_order: Number(v.display_order) || 0,
            is_active: v.is_active === true,
            listings: editing?.listings ?? 0,
          }
          setRows((l) =>
            editing
              ? l.map((c) => (c.id === editing.id ? next : c))
              : [...l, next]
          )
          toast.success(editing ? "Category updated" : "Category added", name)
        }}
      />
    </div>
  )
}

/* ------------------------- Supplier category mappings ---------------------- */

export function CategoryMappingsPage() {
  usePageTitle("Supplier categories")
  const toast = useToast()
  const [rows, setRows] = React.useState(SUPPLIER_CATEGORIES)

  const columns: Column<SupplierCategory>[] = [
    {
      id: "name",
      header: "Supplier category",
      sortValue: (c) => c.supplier_name.toLowerCase(),
      cell: (c) => (
        <div>
          <p className="font-medium">{c.supplier_name}</p>
          <p className="text-xs text-muted-foreground">
            {providerById(c.provider_id)?.slug}
          </p>
        </div>
      ),
    },
    {
      id: "listings",
      header: "Listings",
      align: "right",
      sortValue: (c) => c.listings,
      cell: (c) => c.listings,
    },
    {
      id: "maps",
      header: "Shown to customers under",
      cell: (c) => (
        <Select
          aria-label={`Category for ${c.supplier_name}`}
          value={c.account_category_id ?? ""}
          className="w-52"
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null
            setRows((l) =>
              l.map((x) =>
                x.id === c.id ? { ...x, account_category_id: id } : x
              )
            )
            toast.success(
              "Mapping saved",
              id
                ? `${c.supplier_name} → ${categoryById(id)?.name}`
                : `${c.supplier_name} is now unmapped.`
            )
          }}
        >
          <option value="">Unmapped</option>
          {ACCOUNT_CATEGORIES.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Logs & accounts"
        description="Each supplier groups stock its own way. Map those groups into your categories."
      />
      <SubNav items={SUBNAV} />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(c) => c.id}
        minWidth={620}
        caption="Supplier category mappings"
      />
    </div>
  )
}
