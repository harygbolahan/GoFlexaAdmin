import * as React from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  MoreHorizontal,
  RotateCcw,
  Search,
  X,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Modal, useConfirm } from "@/components/ui/modal"
import { useToast } from "@/components/ui/toast"
import {
  Badge,
  type BadgeTone,
  Card,
  Checkbox,
  DropdownMenu,
  Input,
  MenuItem,
  MenuSeparator,
  Select,
} from "@/components/ui/kit"
import { SectionTitle } from "@/components/sections/overview"
import {
  ORDERS,
  type Order,
  type OrderStatus,
  SERVICES,
  serviceLabel,
} from "@/data/mock"
import { dateTime, shortDate, usd } from "@/lib/format"
import { cn } from "@/lib/utils"

const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  completed: "success",
  processing: "info",
  pending: "warning",
  failed: "danger",
  refunded: "neutral",
}

type SortKey = "createdAt" | "amount" | "customer" | "status"
const PAGE_SIZE = 8
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function OrdersSection({
  query,
  onQueryChange,
}: {
  query: string
  onQueryChange: (q: string) => void
}) {
  const toast = useToast()
  const confirm = useConfirm()

  const [orders, setOrders] = React.useState<Order[]>(ORDERS)
  const [status, setStatus] = React.useState<OrderStatus | "all">("all")
  const [service, setService] = React.useState<string>("all")
  const [sort, setSort] = React.useState<{ key: SortKey; dir: "asc" | "desc" }>(
    { key: "createdAt", dir: "desc" }
  )
  const [page, setPage] = React.useState(1)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [detail, setDetail] = React.useState<Order | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = orders.filter(
      (o) =>
        (status === "all" || o.status === status) &&
        (service === "all" || o.service === service) &&
        (!q ||
          o.id.toLowerCase().includes(q) ||
          o.customer.toLowerCase().includes(q) ||
          o.email.toLowerCase().includes(q) ||
          o.item.toLowerCase().includes(q))
    )
    const dir = sort.dir === "asc" ? 1 : -1
    return filtered.sort((a, b) => {
      const av = a[sort.key]
      const bv = b[sort.key]
      return (av < bv ? -1 : av > bv ? 1 : 0) * dir
    })
  }, [orders, query, status, service, sort])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pages)
  const pageRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const pageIds = pageRows.map((o) => o.id)
  const allOnPage =
    pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const someOnPage = pageIds.some((id) => selected.has(id))

  const resetPage = () => setPage(1)
  const toggleSort = (key: SortKey) => {
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    )
    resetPage()
  }

  const setOrderStatus = (ids: string[], next: OrderStatus) =>
    setOrders((list) =>
      list.map((o) => (ids.includes(o.id) ? { ...o, status: next } : o))
    )

  const markDelivered = (ids: string[]) => {
    setOrderStatus(ids, "completed")
    setSelected(new Set())
    toast.success(
      ids.length === 1
        ? "Order marked delivered"
        : `${ids.length} orders marked delivered`,
      "Customers have been notified."
    )
  }

  const refund = async (order: Order) => {
    const ok = await confirm({
      title: `Refund ${order.id}?`,
      description: `${usd(order.amount)} will be returned to ${order.customer}'s wallet. This cannot be undone.`,
      confirmLabel: "Refund order",
      tone: "danger",
      onConfirm: () => wait(900),
    })
    if (!ok) return
    setOrderStatus([order.id], "refunded")
    setDetailOpen(false)
    toast.show({
      variant: "success",
      title: "Refund issued",
      description: `${usd(order.amount)} returned to ${order.customer}.`,
      action: {
        label: "Undo",
        onClick: () => {
          setOrderStatus([order.id], order.status)
          toast.info(
            "Refund reverted",
            `${order.id} is back to ${order.status}.`
          )
        },
      },
    })
  }

  const exportCsv = () => {
    const header = [
      "id",
      "customer",
      "email",
      "service",
      "item",
      "amount",
      "status",
      "createdAt",
    ]
    const lines = rows.map((o) =>
      [
        o.id,
        o.customer,
        o.email,
        serviceLabel(o.service),
        `"${o.item.replace(/"/g, '""')}"`,
        o.amount,
        o.status,
        o.createdAt,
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

  const copyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id)
      toast.success("Copied", `${id} is on your clipboard.`)
    } catch {
      toast.error("Could not copy", "Your browser blocked clipboard access.")
    }
  }

  const openDetail = (o: Order) => {
    setDetail(o)
    setDetailOpen(true)
  }

  const filtersActive = status !== "all" || service !== "all" || query !== ""

  return (
    <section id="orders" className="scroll-mt-24 space-y-5">
      <SectionTitle
        title="Orders"
        description="Search, filter and act on customer orders."
        action={
          <Button variant="outline" onClick={exportCsv}>
            <Download /> Export CSV
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b p-3.5 sm:p-4">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                onQueryChange(e.target.value)
                resetPage()
              }}
              placeholder="Search by ID, customer or item"
              aria-label="Search orders"
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as OrderStatus | "all")
              resetPage()
            }}
            className="w-40"
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_TONE) as OrderStatus[]).map((s) => (
              <option key={s} value={s} className="capitalize">
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by service"
            value={service}
            onChange={(e) => {
              setService(e.target.value)
              resetPage()
            }}
            className="w-44"
          >
            <option value="all">All services</option>
            {SERVICES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
          {filtersActive && (
            <Button
              variant="ghost"
              onClick={() => {
                setStatus("all")
                setService("all")
                onQueryChange("")
                resetPage()
              }}
            >
              <X /> Clear
            </Button>
          )}
        </div>

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b bg-primary/8 px-4 py-2.5 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <Button size="sm" onClick={() => markDelivered([...selected])}>
              <CheckCheck /> Mark delivered
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Clear selection
            </Button>
          </div>
        )}

        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-12 px-4 py-2.5">
                  <Checkbox
                    label="Select all orders on this page"
                    checked={allOnPage}
                    indeterminate={!allOnPage && someOnPage}
                    onCheckedChange={(c) =>
                      setSelected((prev) => {
                        const next = new Set(prev)
                        pageIds.forEach((id) =>
                          c ? next.add(id) : next.delete(id)
                        )
                        return next
                      })
                    }
                  />
                </th>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  Order
                </th>
                <SortHead
                  k="customer"
                  label="Customer"
                  sort={sort}
                  onToggle={toggleSort}
                />
                <th scope="col" className="px-4 py-2.5 text-left font-medium">
                  Service
                </th>
                <SortHead
                  k="amount"
                  label="Amount"
                  sort={sort}
                  onToggle={toggleSort}
                />
                <SortHead
                  k="status"
                  label="Status"
                  sort={sort}
                  onToggle={toggleSort}
                />
                <SortHead
                  k="createdAt"
                  label="Date"
                  sort={sort}
                  onToggle={toggleSort}
                />
                <th scope="col" className="w-12 px-4 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {pageRows.map((o) => (
                <tr
                  key={o.id}
                  className={cn(
                    "transition-colors hover:bg-muted/40",
                    selected.has(o.id) && "bg-primary/5"
                  )}
                >
                  <td className="px-4 py-3">
                    <Checkbox
                      label={`Select order ${o.id}`}
                      checked={selected.has(o.id)}
                      onCheckedChange={(c) =>
                        setSelected((prev) => {
                          const next = new Set(prev)
                          if (c) next.add(o.id)
                          else next.delete(o.id)
                          return next
                        })
                      }
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openDetail(o)}
                      className="font-semibold text-primary hover:underline"
                    >
                      {o.id}
                    </button>
                    <p className="max-w-56 truncate text-xs text-muted-foreground">
                      {o.item}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{o.customer}</p>
                    <p className="text-xs text-muted-foreground">{o.email}</p>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {serviceLabel(o.service)}
                  </td>
                  <td className="px-4 py-3 font-medium tabular-nums">
                    {usd(o.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={STATUS_TONE[o.status]}
                      dot
                      className="capitalize"
                    >
                      {o.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                    {shortDate(o.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DropdownMenu
                      triggerLabel={`Actions for ${o.id}`}
                      triggerClassName={buttonVariants({
                        variant: "ghost",
                        size: "icon-sm",
                      })}
                      trigger={<MoreHorizontal />}
                    >
                      <MenuItem icon={Eye} onClick={() => openDetail(o)}>
                        View details
                      </MenuItem>
                      <MenuItem icon={Copy} onClick={() => copyId(o.id)}>
                        Copy order ID
                      </MenuItem>
                      <MenuItem
                        icon={CheckCheck}
                        onClick={() => markDelivered([o.id])}
                      >
                        Mark delivered
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem
                        icon={RotateCcw}
                        danger
                        onClick={() => refund(o)}
                      >
                        Refund order
                      </MenuItem>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {pageRows.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Search className="size-5" />
              </span>
              <p className="font-heading font-semibold">No orders match</p>
              <p className="text-sm text-muted-foreground">
                Try a different search or clear the filters.
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
          <span>
            {rows.length === 0
              ? "0 results"
              : `${(safePage - 1) * PAGE_SIZE + 1}-${Math.min(safePage * PAGE_SIZE, rows.length)} of ${rows.length}`}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="min-w-16 text-center">
              Page {safePage} / {pages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={safePage >= pages}
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </Card>

      {/* Order detail slide-over */}
      <Modal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        side="right"
        title={detail ? `Order ${detail.id}` : "Order"}
        description={detail ? dateTime(detail.createdAt) : undefined}
        footer={
          detail && (
            <>
              <Button variant="outline" onClick={() => copyId(detail.id)}>
                <Copy /> Copy ID
              </Button>
              <Button
                variant="outline"
                disabled={
                  detail.status === "completed" || detail.status === "refunded"
                }
                onClick={() => {
                  markDelivered([detail.id])
                  setDetail({ ...detail, status: "completed" })
                }}
              >
                <CheckCheck /> Mark delivered
              </Button>
              <Button
                disabled={detail.status === "refunded"}
                className="bg-destructive text-white hover:bg-destructive/85"
                onClick={() => refund(detail)}
              >
                <RotateCcw /> Refund
              </Button>
            </>
          )
        }
      >
        {detail && (
          <OrderDetail
            order={orders.find((o) => o.id === detail.id) ?? detail}
          />
        )}
      </Modal>
    </section>
  )
}

function SortHead({
  k,
  label,
  sort,
  onToggle,
}: {
  k: SortKey
  label: string
  sort: { key: SortKey; dir: "asc" | "desc" }
  onToggle: (key: SortKey) => void
}) {
  const active = sort.key === k
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
  return (
    <th
      scope="col"
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className="px-4 py-2.5 text-left font-medium"
    >
      <button
        type="button"
        onClick={() => onToggle(k)}
        className="inline-flex items-center gap-1.5 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {label}
        <Icon className={cn("size-3.5", !active && "opacity-40")} />
      </button>
    </th>
  )
}

function OrderDetail({ order }: { order: Order }) {
  const fields: [string, React.ReactNode][] = [
    [
      "Status",
      <Badge
        key="s"
        tone={STATUS_TONE[order.status]}
        dot
        className="capitalize"
      >
        {order.status}
      </Badge>,
    ],
    ["Customer", order.customer],
    ["Email", order.email],
    ["Service", serviceLabel(order.service)],
    ["Item", order.item],
    [
      "Amount",
      <span key="a" className="font-semibold">
        {usd(order.amount)}
      </span>,
    ],
  ]
  const steps = [
    { label: "Order placed", done: true },
    { label: "Payment confirmed", done: true },
    { label: "Sent to supplier", done: order.status !== "pending" },
    {
      label:
        order.status === "failed"
          ? "Supplier failed"
          : order.status === "refunded"
            ? "Refunded to wallet"
            : "Delivered",
      done:
        order.status === "completed" ||
        order.status === "failed" ||
        order.status === "refunded",
    },
  ]
  return (
    <div className="space-y-6 pb-2">
      <dl className="divide-y rounded-xl border">
        {fields.map(([k, v]) => (
          <div
            key={k}
            className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
          >
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h4 className="mb-3 font-heading text-sm font-semibold">Timeline</h4>
        <ol className="space-y-0">
          {steps.map((s, i) => (
            <li key={s.label} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    "absolute top-5 left-[7px] h-full w-px",
                    s.done ? "bg-primary/40" : "bg-border"
                  )}
                />
              )}
              <span
                className={cn(
                  "relative mt-0.5 size-4 shrink-0 rounded-full border-2",
                  s.done ? "border-primary bg-primary" : "border-input bg-card"
                )}
              />
              <span
                className={cn(
                  "text-sm",
                  s.done ? "font-medium" : "text-muted-foreground"
                )}
              >
                {s.label}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
