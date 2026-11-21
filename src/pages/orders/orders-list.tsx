import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { Copy, Download, Eye, MoreHorizontal, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { DropdownMenu, MenuItem, Select } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { PageHeader, UserCell } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { providerById } from "@/data/catalog"
import { humanize, shortId, VERTICALS, verticalLabel } from "@/data/common"
import {
  ORDER_STATUSES,
  ORDERS,
  type Order,
  type OrderStatus,
} from "@/data/orders"
import { userById } from "@/data/users"
import { useCopy, usePageTitle } from "@/lib/hooks"
import { dateTime, usd } from "@/lib/format"

export function OrdersListPage() {
  usePageTitle("Orders")
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const copy = useCopy()

  // Filters live in the URL so a filtered list can be linked to.
  const q = params.get("q") ?? ""
  const status = params.get("status") ?? "all"
  const vertical = params.get("vertical") ?? "all"

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value && value !== "all") next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return ORDERS.filter((o) => {
      if (status !== "all" && o.status !== status) return false
      if (vertical !== "all" && o.vertical !== vertical) return false
      if (!needle) return true
      const user = userById(o.user_id)
      return [
        o.uuid,
        shortId(o.uuid),
        o.description,
        o.provider_reference ?? "",
        user?.full_name ?? "",
        user?.email ?? "",
        user?.username ?? "",
      ].some((v) => v.toLowerCase().includes(needle))
    })
  }, [q, status, vertical])

  const exportCsv = () => {
    const header = [
      "order",
      "customer",
      "vertical",
      "description",
      "total_usd",
      "status",
      "created_at",
    ]
    const lines = rows.map((o) =>
      [
        o.uuid,
        userById(o.user_id)?.email ?? "",
        o.vertical,
        `"${o.description.replace(/"/g, '""')}"`,
        o.total_price,
        o.status,
        o.created_at,
      ].join(",")
    )
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "goflexa-orders.csv"
    a.click()
    URL.revokeObjectURL(url)
    toast.success(
      "Export ready",
      `${rows.length} orders saved to goflexa-orders.csv.`
    )
  }

  const columns: Column<Order>[] = [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div className="min-w-0">
          <Link
            to={`/orders/${o.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{shortId(o.uuid)}
          </Link>
          <p className="max-w-60 truncate text-xs text-muted-foreground">
            {o.description}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (o) => <UserCell id={o.user_id} />,
    },
    {
      id: "vertical",
      header: "Service",
      cell: (o) => (
        <div>
          <p>{verticalLabel(o.vertical)}</p>
          <p className="text-xs text-muted-foreground">
            {providerById(o.provider_id)?.label}
          </p>
        </div>
      ),
    },
    {
      id: "total",
      header: "Total",
      sortValue: (o) => o.total_price,
      cell: (o) => (
        <span className="font-medium tabular-nums">{usd(o.total_price)}</span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (o) => o.status,
      cell: (o) => <StatusBadge status={o.status} />,
    },
    {
      id: "date",
      header: "Placed",
      sortValue: (o) => o.created_at,
      cell: (o) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(o.created_at)}
        </span>
      ),
    },
  ]

  const filtersActive = q !== "" || status !== "all" || vertical !== "all"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Every purchase across numbers, eSIM, boosting, data and accounts."
        actions={
          <Button variant="outline" onClick={exportCsv}>
            <Download /> Export CSV
          </Button>
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(o) => o.uuid}
        initialSort={{ id: "date", dir: "desc" }}
        pageSize={10}
        minWidth={860}
        caption="Orders"
        empty={{
          title: "No orders match",
          description: "Try a different search or clear the filters.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={(v) => setParam("q", v)}
              placeholder="Search by order, customer or item"
            />
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setParam("status", e.target.value)}
              className="w-44"
            >
              <option value="all">All statuses</option>
              {ORDER_STATUSES.map((s: OrderStatus) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by service"
              value={vertical}
              onChange={(e) => setParam("vertical", e.target.value)}
              className="w-44"
            >
              <option value="all">All services</option>
              {VERTICALS.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </Select>
            {filtersActive && (
              <Button
                variant="ghost"
                onClick={() => setParams({}, { replace: true })}
              >
                <X /> Clear
              </Button>
            )}
          </>
        }
        actions={(o) => (
          <DropdownMenu
            triggerLabel={`Actions for order ${shortId(o.uuid)}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Eye} onClick={() => navigate(`/orders/${o.uuid}`)}>
              View order
            </MenuItem>
            <MenuItem
              icon={Copy}
              onClick={() => copy(o.uuid, "Order ID copied")}
            >
              Copy order ID
            </MenuItem>
          </DropdownMenu>
        )}
      />
    </div>
  )
}
