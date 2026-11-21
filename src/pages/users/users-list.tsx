import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { Eye, MoreHorizontal, ShieldCheck, Wallet, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, DropdownMenu, MenuItem, Select } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { Avatar, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { TIERS, tierLabel } from "@/data/common"
import { walletBalance } from "@/data/finance"
import { ordersByUser } from "@/data/orders"
import { ROLE_LABEL, USERS, type AdminUser } from "@/data/users"
import { usePageTitle } from "@/lib/hooks"
import { dateTime, fullDate, usd } from "@/lib/format"

export function UsersListPage() {
  usePageTitle("Users")
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const q = params.get("q") ?? ""
  const tier = params.get("tier") ?? "all"
  const status = params.get("status") ?? "all"
  const role = params.get("role") ?? "all"
  const trashed = params.get("trashed") ?? "without"

  const setParam = (key: string, value: string, empty = "all") =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value && value !== empty) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return USERS.filter((u) => {
      if (trashed === "without" && u.deleted_at) return false
      if (trashed === "only" && !u.deleted_at) return false
      if (tier !== "all" && u.tier !== tier) return false
      if (status !== "all" && u.status !== status) return false
      if (role !== "all" && u.role !== role) return false
      if (!needle) return true
      return [u.full_name, u.username, u.email, u.phone ?? ""].some((v) =>
        v.toLowerCase().includes(needle)
      )
    })
  }, [q, tier, status, role, trashed])

  const columns: Column<AdminUser>[] = [
    {
      id: "user",
      header: "User",
      sortValue: (u) => u.full_name.toLowerCase(),
      cell: (u) => (
        <Link to={`/users/${u.id}`} className="group flex items-center gap-3">
          <Avatar name={u.full_name} />
          <div className="min-w-0">
            <p className="truncate font-medium group-hover:text-primary">
              {u.full_name}
              {u.deleted_at && (
                <Badge tone="danger" className="ml-2">
                  Deleted
                </Badge>
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              @{u.username} · {u.email}
            </p>
          </div>
        </Link>
      ),
    },
    {
      id: "role",
      header: "Role",
      cell: (u) =>
        u.role === "user" ? (
          <span className="text-muted-foreground">Customer</span>
        ) : (
          <Badge tone={u.role === "admin" ? "brand" : "info"}>
            {ROLE_LABEL[u.role]}
          </Badge>
        ),
    },
    {
      id: "tier",
      header: "Tier",
      sortValue: (u) => u.tier,
      cell: (u) => (
        <Badge
          tone={
            u.tier === "end_user"
              ? "neutral"
              : u.tier === "reseller"
                ? "brand"
                : "info"
          }
        >
          {tierLabel(u.tier)}
        </Badge>
      ),
    },
    {
      id: "wallet",
      header: "Wallet",
      align: "right",
      sortValue: (u) => walletBalance(u.id),
      cell: (u) => (
        <span className="font-medium tabular-nums">
          {usd(walletBalance(u.id))}
        </span>
      ),
    },
    {
      id: "orders",
      header: "Orders",
      align: "right",
      sortValue: (u) => ordersByUser(u.id).length,
      cell: (u) => (
        <span className="text-muted-foreground tabular-nums">
          {ordersByUser(u.id).length}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (u) => u.status,
      cell: (u) => (
        <StatusBadge
          status={u.status}
          tone={u.status === "active" ? "success" : "danger"}
        />
      ),
    },
    {
      id: "login",
      header: "Last sign-in",
      sortValue: (u) => u.last_login_at ?? "",
      cell: (u) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {u.last_login_at ? dateTime(u.last_login_at) : "Never"}
        </span>
      ),
    },
    {
      id: "joined",
      header: "Joined",
      sortValue: (u) => u.created_at,
      cell: (u) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {fullDate(u.created_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" ||
    tier !== "all" ||
    status !== "all" ||
    role !== "all" ||
    trashed !== "without"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Customers and staff. Open a user to manage their account, wallet and access."
      />

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(u) => u.id}
        initialSort={{ id: "joined", dir: "desc" }}
        minWidth={980}
        caption="Users"
        empty={{
          title: "No users match",
          description: "Try a different search or clear the filters.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={(v) => setParam("q", v)}
              placeholder="Search name, username, email or phone"
            />
            <Select
              aria-label="Filter by tier"
              value={tier}
              onChange={(e) => setParam("tier", e.target.value)}
              className="w-36"
            >
              <option value="all">All tiers</option>
              {TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setParam("status", e.target.value)}
              className="w-36"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
            <Select
              aria-label="Filter by role"
              value={role}
              onChange={(e) => setParam("role", e.target.value)}
              className="w-36"
            >
              <option value="all">All roles</option>
              <option value="user">Customers</option>
              <option value="assistant">Assistants</option>
              <option value="admin">Admins</option>
            </Select>
            <Select
              aria-label="Deleted users"
              value={trashed}
              onChange={(e) => setParam("trashed", e.target.value, "without")}
              className="w-40"
            >
              <option value="without">Hide deleted</option>
              <option value="with">Include deleted</option>
              <option value="only">Deleted only</option>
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
        actions={(u) => (
          <DropdownMenu
            triggerLabel={`Actions for ${u.full_name}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Eye} onClick={() => navigate(`/users/${u.id}`)}>
              View user
            </MenuItem>
            <MenuItem
              icon={Wallet}
              onClick={() => navigate(`/users/${u.id}/wallet`)}
            >
              Wallet and ledger
            </MenuItem>
            <MenuItem
              icon={ShieldCheck}
              onClick={() => navigate(`/users/${u.id}/audit`)}
            >
              Audit trail
            </MenuItem>
          </DropdownMenu>
        )}
      />
    </div>
  )
}
