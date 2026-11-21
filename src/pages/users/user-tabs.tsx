import { Link } from "react-router-dom"
import { Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/kit"
import { DataTable, type Column } from "@/components/ui/data-table"
import { StatusBadge } from "@/components/ui/status"
import { useAuth } from "@/auth/auth"
import { humanize, shortId, verticalLabel } from "@/data/common"
import {
  depositsForUser,
  ledgerForUser,
  walletBalance,
  type Deposit,
  type LedgerEntry,
} from "@/data/finance"
import { ordersByUser, type Order } from "@/data/orders"
import { auditForUser, type AuditLog } from "@/data/support"
import { useUser } from "@/pages/users/user-detail"
import { AuditSummary } from "@/pages/audit-logs"
import { dateTime, usd, usd4 } from "@/lib/format"
import { cn } from "@/lib/utils"

/* Sub-pages of /users/:id. Each is its own route. */

export function UserWalletPage() {
  const { user, openAdjust } = useUser()
  const { isAdmin } = useAuth()
  const rows = ledgerForUser(user.id)

  const columns: Column<LedgerEntry>[] = [
    {
      id: "date",
      header: "Date",
      sortValue: (e) => e.created_at,
      cell: (e) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(e.created_at)}
        </span>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: (e) => (
        <Badge tone={e.amount >= 0 ? "success" : "neutral"}>
          {humanize(e.type)}
        </Badge>
      ),
    },
    {
      id: "desc",
      header: "Description",
      cell: (e) => (
        <div className="min-w-0">
          <p className="max-w-80 truncate">{e.description}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {e.reference}
          </p>
        </div>
      ),
    },
    {
      id: "amount",
      header: "Amount",
      align: "right",
      sortValue: (e) => e.amount,
      cell: (e) => (
        <span
          className={cn(
            "font-medium tabular-nums",
            e.amount >= 0 ? "text-success" : "text-foreground"
          )}
        >
          {e.amount >= 0 ? "+" : "−"}
          {usd4(Math.abs(e.amount))}
        </span>
      ),
    },
    {
      id: "balance",
      header: "Balance after",
      align: "right",
      cell: (e) => (
        <span className="text-muted-foreground tabular-nums">
          {usd(e.balance_after)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <p className="text-[13px] text-muted-foreground">Current balance</p>
          <p className="font-heading text-3xl font-semibold">
            {usd(walletBalance(user.id))}
          </p>
        </div>
        {isAdmin && (
          <Button variant="outline" onClick={openAdjust}>
            <Wallet /> Adjust wallet
          </Button>
        )}
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(e) => e.id}
        initialSort={{ id: "date", dir: "desc" }}
        minWidth={700}
        caption="Wallet ledger"
        empty={{ title: "No ledger entries yet" }}
      />
    </div>
  )
}

export function UserOrdersPage() {
  const { user } = useUser()
  const rows = ordersByUser(user.id)

  const columns: Column<Order>[] = [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div>
          <Link
            to={`/orders/${o.uuid}`}
            className="font-semibold text-primary hover:underline"
          >
            #{shortId(o.uuid)}
          </Link>
          <p className="max-w-64 truncate text-xs text-muted-foreground">
            {o.description}
          </p>
        </div>
      ),
    },
    {
      id: "service",
      header: "Service",
      cell: (o) => verticalLabel(o.vertical),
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

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getKey={(o) => o.uuid}
      initialSort={{ id: "date", dir: "desc" }}
      minWidth={680}
      caption="Orders from this user"
      empty={{
        title: "No orders yet",
        description: "Orders this user places will show up here.",
      }}
    />
  )
}

export function UserDepositsPage() {
  const { user } = useUser()
  const rows = depositsForUser(user.id)

  const columns: Column<Deposit>[] = [
    {
      id: "ref",
      header: "Deposit",
      cell: (d) => (
        <div>
          <Link
            to={`/deposits/${d.id}`}
            className="font-semibold text-primary hover:underline"
          >
            {d.gateway_reference}
          </Link>
          <p className="text-xs text-muted-foreground capitalize">
            {d.gateway}
          </p>
        </div>
      ),
    },
    {
      id: "requested",
      header: "Requested",
      sortValue: (d) => d.requested_amount,
      cell: (d) => (
        <span className="tabular-nums">{usd(d.requested_amount)}</span>
      ),
    },
    {
      id: "credited",
      header: "Credited",
      cell: (d) => (
        <span className="tabular-nums">
          {d.credited === null ? "—" : usd(d.credited)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (d) => <StatusBadge status={d.status} />,
    },
    {
      id: "date",
      header: "Created",
      sortValue: (d) => d.created_at,
      cell: (d) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(d.created_at)}
        </span>
      ),
    },
  ]

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getKey={(d) => d.id}
      initialSort={{ id: "date", dir: "desc" }}
      minWidth={640}
      caption="Deposits from this user"
      empty={{ title: "No deposits yet" }}
    />
  )
}

export function UserAuditPage() {
  const { user } = useUser()
  const rows = auditForUser(user.id)

  const columns: Column<AuditLog>[] = [
    {
      id: "date",
      header: "When",
      sortValue: (a) => a.created_at,
      cell: (a) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTime(a.created_at)}
        </span>
      ),
    },
    {
      id: "action",
      header: "Action",
      cell: (a) => <code className="font-mono text-[12px]">{a.action}</code>,
    },
    {
      id: "who",
      header: "Done by",
      cell: (a) => a.actor?.full_name ?? "System",
    },
    { id: "what", header: "Changes", cell: (a) => <AuditSummary log={a} /> },
  ]

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getKey={(a) => a.id}
      initialSort={{ id: "date", dir: "desc" }}
      minWidth={680}
      caption="Audit trail"
      empty={{
        title: "Nothing recorded",
        description: "Actions done to this user, and by them, appear here.",
      }}
    />
  )
}
