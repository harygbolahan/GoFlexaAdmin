import * as React from "react"
import { Pencil, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Select, Switch } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { FormDialog } from "@/components/ui/form-dialog"
import { PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ESIM_PACKAGES, type EsimPackage } from "@/data/catalog"
import { dataSize, usd4 } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

export function EsimPackagesPage() {
  usePageTitle("eSIM packages")
  const toast = useToast()
  const run = useMockAction()
  const [rows, setRows] = React.useState(ESIM_PACKAGES)
  const [q, setQ] = React.useState("")
  const [region, setRegion] = React.useState("all")
  const [editing, setEditing] = React.useState<EsimPackage | null>(null)

  const regions = [...new Set(rows.map((p) => p.region))]
  const visible = rows.filter(
    (p) =>
      (region === "all" || p.region === region) &&
      (!q.trim() ||
        `${p.name} ${p.display_name ?? ""} ${p.package_code}`
          .toLowerCase()
          .includes(q.trim().toLowerCase()))
  )
  const patch = (id: number, change: Partial<EsimPackage>) =>
    setRows((l) => l.map((p) => (p.id === id ? { ...p, ...change } : p)))

  const columns: Column<EsimPackage>[] = [
    {
      id: "name",
      header: "Package",
      sortValue: (p) => (p.display_name ?? p.name).toLowerCase(),
      cell: (p) => (
        <div className="min-w-0">
          <p className="max-w-64 truncate font-medium">
            {p.display_name ?? p.name}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {p.package_code}
          </p>
        </div>
      ),
    },
    {
      id: "region",
      header: "Coverage",
      sortValue: (p) => p.region,
      cell: (p) => (
        <div>
          <p>{p.region}</p>
          <p className="text-xs text-muted-foreground">
            {p.countries.slice(0, 4).join(", ")}
            {p.countries.length > 4 ? "…" : ""}
          </p>
        </div>
      ),
    },
    {
      id: "plan",
      header: "Data / validity",
      sortValue: (p) => p.data_mb,
      cell: (p) => (
        <span className="whitespace-nowrap">
          {dataSize(p.data_mb)}
          <span className="text-muted-foreground"> · {p.validity_days}d</span>
        </span>
      ),
    },
    {
      id: "cost",
      header: "Cost",
      align: "right",
      sortValue: (p) => p.cost_usd,
      cell: (p) => <span className="tabular-nums">{usd4(p.cost_usd)}</span>,
    },
    {
      id: "markup",
      header: "Markup",
      cell: (p) =>
        p.override ? (
          <Badge tone="brand">{p.override}</Badge>
        ) : (
          <span className="text-muted-foreground">Tier default</span>
        ),
    },
    {
      id: "listed",
      header: "Listed",
      cell: (p) => (
        <div className="flex items-center gap-2">
          <Switch
            label={`List ${p.name}`}
            checked={p.is_active && !p.hidden}
            onCheckedChange={(v) =>
              patch(p.id, { is_active: true, hidden: !v })
            }
          />
          {!p.is_active && <Badge>Off at supplier</Badge>}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="eSIM"
        description="Packages synced from the supplier. New packages stay hidden until you list them."
        actions={
          <Button
            variant="outline"
            onClick={() =>
              run({
                loading: "Pulling packages from the supplier…",
                success: "Catalogue synced (2 new packages, hidden)",
              })
            }
          >
            <RefreshCw /> Sync packages
          </Button>
        }
      />
      <DataTable
        rows={visible}
        columns={columns}
        getKey={(p) => p.id}
        minWidth={960}
        caption="eSIM packages"
        empty={{ title: "No packages match" }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search packages"
            />
            <Select
              aria-label="Filter by region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-48"
            >
              <option value="all">All regions</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </>
        }
        actions={(p) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${p.name}`}
            onClick={() => setEditing(p)}
          >
            <Pencil />
          </Button>
        )}
      />
      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title="Edit package"
        description={editing?.name}
        size="sm"
        fields={[
          {
            name: "display_name",
            label: "Display name",
            hint: "Leave empty to use the supplier's name.",
          },
          {
            name: "hidden",
            label: "Hidden",
            type: "switch",
            hint: "Keep it out of the customer catalogue.",
          },
        ]}
        initial={{
          display_name: editing?.display_name ?? "",
          hidden: editing?.hidden ?? false,
        }}
        onSubmit={(v) => {
          if (!editing) return
          patch(editing.id, {
            display_name: String(v.display_name).trim() || null,
            hidden: v.hidden === true,
          })
          toast.success("Package updated")
        }}
      />
    </div>
  )
}
