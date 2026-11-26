import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import {
  Ban,
  ChevronDown,
  Copy,
  Download,
  Eye,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Badge,
  Card,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  Popover,
  Select,
} from "@/components/ui/kit"
import {
  DataTable,
  SearchBox,
  type Column,
  usePerPage,
} from "@/components/ui/data-table"
import { Avatar, Notice, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import { useLevels } from "@/lib/api/config"
import {
  getUserStats,
  listUsers,
  permissions,
  roleOf,
  ROLE_LABEL,
  type AdminUser,
  type UserFilters,
  type UserSort,
  type UserStats,
} from "@/lib/api/users"
import { useCopy, usePageTitle } from "@/lib/hooks"
import { useToast } from "@/components/ui/toast"
import { downloadCsv, EXPORT_CAP, fetchAllPages } from "@/lib/csv"
import { dateTime, num, usd } from "@/lib/format"
import { cn } from "@/lib/utils"

/** "Nov 22, 2026, 3:04 PM". */
const dateTimeWithYear = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

function UserStatCards() {
  const [stats, setStats] = React.useState<UserStats | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getUserStats(ctrl.signal)
      .then(setStats)
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [])

  if (failed) return null

  const cards: {
    label: string
    value: string
    note: string
    icon: React.ElementType
  }[] = stats
    ? [
        {
          label: "Customers",
          value: num(stats.customers),
          note: `${num(stats.deleted)} deleted`,
          icon: Users,
        },
        {
          label: "New this week",
          value: num(stats.new_7d),
          note: `${num(stats.new_today)} today`,
          icon: UserPlus,
        },
        {
          label: "Suspended",
          value: num(stats.suspended),
          note: stats.suspended === 1 ? "account blocked" : "accounts blocked",
          icon: Ban,
        },
        {
          label: "Staff",
          value: num(stats.admins + stats.assistants),
          note: `${num(stats.admins)} admin${stats.admins === 1 ? "" : "s"} · ${num(stats.assistants)} assistant${stats.assistants === 1 ? "" : "s"}`,
          icon: ShieldCheck,
        },
        ...(stats.wallet_total
          ? [
              {
                label: "Wallet balances",
                value: usd(Number(stats.wallet_total.amount)),
                note: `held across ${num(stats.wallets_with_balance ?? 0)} wallet${stats.wallets_with_balance === 1 ? "" : "s"}`,
                icon: Wallet,
              },
            ]
          : []),
      ]
    : []

  const count = stats ? cards.length : 4
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4",
        count === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4"
      )}
    >
      {stats
        ? cards.map((c, i) => (
            <Card
              key={c.label}
              className={cn(
                "p-4 sm:p-5",
                count === 5 && i === 4 && "col-span-2 lg:col-span-1"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  {c.label}
                </span>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <c.icon className="size-4" />
                </span>
              </div>
              <p className="mt-3 truncate font-heading text-2xl font-semibold tabular-nums">
                {c.value}
              </p>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {c.note}
              </p>
            </Card>
          ))
        : Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="h-[118px] animate-pulse rounded-2xl border bg-muted/40"
            />
          ))}
    </div>
  )
}

const SORTS: { value: UserSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "last_login", label: "Last sign-in" },
  { value: "balance", label: "Wallet balance" },
]

export function UsersListPage() {
  usePageTitle("Users")
  const [perPage, setPerPage] = usePerPage()
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const level = params.get("level") ?? "all"
  const levels = useLevels()
  const status = params.get("status") ?? "all"
  const role = params.get("role") ?? "all"
  const trashed = params.get("trashed") ?? "without"
  const below = params.get("balance_below") ?? ""
  const above = params.get("balance_above") ?? ""
  const active = params.get("active") ?? ""
  const verified = params.get("verified") ?? "all"
  const sort = (params.get("sort") ?? "newest") as UserSort
  const toast = useToast()
  const copy = useCopy()
  const [exporting, setExporting] = React.useState(false)
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<AdminUser[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  // Search as you type, a moment after the last key.
  React.useEffect(() => {
    if (search === q) return
    const id = window.setTimeout(() => setParam("q", search.trim(), ""), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  const filters: UserFilters = {
    q: q || undefined,
    level: level === "all" ? undefined : level,
    status: status === "all" ? undefined : (status as UserFilters["status"]),
    role: role === "all" ? undefined : (role as UserFilters["role"]),
    trashed:
      trashed === "without" ? undefined : (trashed as UserFilters["trashed"]),
    balance_below: below || undefined,
    balance_above: above || undefined,
    active_within_days: Number(active) || undefined,
    email_verified: verified === "all" ? undefined : verified === "yes",
    sort: sort === "newest" ? undefined : sort,
    page,
    per_page: perPage,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    const query = JSON.parse(requestKey) as UserFilters
    listUsers(query, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load users."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const columns: Column<AdminUser>[] = [
    {
      id: "user",
      header: "User",
      cell: (u) => (
        <Link to={`/users/${u.id}`} className="group flex items-center gap-3">
          <Avatar name={u.full_name || u.username} />
          <div className="min-w-0">
            <p className="truncate font-medium group-hover:text-primary">
              {u.full_name || `@${u.username}`}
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
      cell: (u) => {
        const r = roleOf(u)
        return r === "user" ? (
          <span className="text-muted-foreground">Customer</span>
        ) : (
          <Badge tone={r === "admin" ? "brand" : "info"}>{ROLE_LABEL[r]}</Badge>
        )
      },
    },
    {
      id: "level",
      header: "Level",
      cell: (u) => <LevelBadge user={u} />,
    },
    {
      id: "wallet",
      header: "Wallet",
      align: "right",
      serverSort: "balance",
      cell: (u) => (
        <span className="font-medium tabular-nums">
          {usd(Number(u.wallet_balance?.amount ?? 0))}
        </span>
      ),
    },
    {
      id: "orders",
      header: "Orders",
      align: "right",
      cell: (u) => (
        <span className="text-muted-foreground tabular-nums">
          {u.orders_count ?? 0}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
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
      serverSort: "last_login",
      cell: (u) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {u.last_login_at ? dateTime(u.last_login_at) : "Never"}
        </span>
      ),
    },
    {
      id: "joined",
      header: "Joined",
      cell: (u) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {dateTimeWithYear(u.created_at)}
        </span>
      ),
    },
  ]

  const filtersActive =
    q !== "" ||
    level !== "all" ||
    status !== "all" ||
    role !== "all" ||
    trashed !== "without" ||
    below !== "" ||
    above !== "" ||
    active !== "" ||
    verified !== "all" ||
    sort !== "newest"
  const moreFilters =
    (below !== "" ? 1 : 0) +
    (above !== "" ? 1 : 0) +
    (active !== "" ? 1 : 0) +
    (verified !== "all" ? 1 : 0)

  /** Every user matching the filters (up to the export cap). */
  const everyone = async () => {
    const { rows: all, truncated } = await fetchAllPages((p, n) =>
      listUsers({ ...filters, page: p, per_page: n })
    )
    if (truncated)
      toast.warning(
        `Only the first ${num(EXPORT_CAP)} users`,
        "Narrow the filters to reach the rest."
      )
    return all
  }

  const runExport = async (kind: "csv" | "emails" | "phones") => {
    setExporting(true)
    try {
      const all = await everyone()
      if (kind === "csv") {
        downloadCsv(
          "users.csv",
          [
            "id",
            "username",
            "full_name",
            "email",
            "email_verified",
            "phone",
            "level",
            "total_spent_usd",
            "status",
            "role",
            "balance_usd",
            "orders",
            "last_login_at",
            "created_at",
          ],
          all.map((u) => [
            u.id,
            u.username,
            u.full_name,
            u.email,
            u.email_verified ? "yes" : "no",
            u.phone ?? "",
            u.level.key,
            u.total_spent.amount,
            u.status,
            roleOf(u),
            u.wallet_balance?.amount ?? "0",
            u.orders_count ?? 0,
            u.last_login_at ?? "",
            u.created_at,
          ])
        )
        toast.success(
          "Export ready",
          `${num(all.length)} users saved to users.csv.`
        )
      } else {
        const values = [
          ...new Set(
            all
              .map((u) => (kind === "emails" ? u.email : u.phone))
              .filter((v): v is string => Boolean(v))
          ),
        ]
        await copy(
          values.join(", "),
          `${num(values.length)} ${kind === "emails" ? "email addresses" : "phone numbers"} copied`
        )
      }
    } catch (err) {
      toast.error("Couldn't export users", errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Customers and staff. Open a user to manage their account, wallet and access."
        actions={
          <DropdownMenu
            triggerLabel="Export users"
            triggerClassName={buttonVariants({ variant: "outline" })}
            trigger={
              <>
                {exporting ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Download />
                )}
                Export <ChevronDown className="opacity-60" />
              </>
            }
          >
            <MenuItem
              icon={Download}
              onClick={() => runExport("csv")}
              disabled={exporting}
            >
              Download CSV
            </MenuItem>
            <MenuItem
              icon={Copy}
              onClick={() => runExport("emails")}
              disabled={exporting}
            >
              Copy all emails
            </MenuItem>
            <MenuItem
              icon={Copy}
              onClick={() => runExport("phones")}
              disabled={exporting}
            >
              Copy all phone numbers
            </MenuItem>
          </DropdownMenu>
        }
      />

      <UserStatCards />

      {error && (
        <Notice tone="danger" title="Couldn't load users">
          {error}
        </Notice>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(u) => u.id}
        rowHref={(u) => `/users/${u.id}`}
        minWidth={isAdmin ? 1240 : 1170}
        caption="Users"
        empty={{
          title: filtersActive ? "No users match" : "No users yet",
          description: filtersActive
            ? "Try a different search or clear the filters."
            : undefined,
        }}
        server={{
          page: meta?.current_page ?? page,
          lastPage: meta?.last_page ?? 1,
          total: meta?.total ?? 0,
          perPage: meta?.per_page ?? perPage,
          loading,
          onPageChange: (p) => setParam("page", String(p), "1"),
          onPerPageChange: (n) => {
            setPerPage(n)
            setParam("page", "1", "1")
          },
          sort: sort === "newest" ? null : sort,
          onSortChange: (s) => setParam("sort", s ?? "newest", "newest"),
        }}
        toolbar={
          <>
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder="Search name, username, email or phone"
            />
            {/* Two even columns on phones; one row of fixed-width filters from sm up. */}
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <Select
                aria-label="Filter by level"
                value={level}
                onChange={(e) => setParam("level", e.target.value)}
                className="w-full sm:w-36"
              >
                <option value="all">All levels</option>
                {levels.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by status"
                value={status}
                onChange={(e) => setParam("status", e.target.value)}
                className="w-full sm:w-36"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </Select>
              <Select
                aria-label="Filter by role"
                value={role}
                onChange={(e) => setParam("role", e.target.value)}
                className="w-full sm:w-36"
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
                className="w-full sm:w-40"
              >
                <option value="without">Hide deleted</option>
                <option value="with">Include deleted</option>
                <option value="only">Deleted only</option>
              </Select>
              <Popover
                triggerLabel="More filters"
                align="start"
                triggerClassName={cn(
                  buttonVariants({ variant: "outline" }),
                  "w-full sm:w-auto"
                )}
                trigger={
                  <>
                    <SlidersHorizontal /> More filters
                    {moreFilters > 0 && (
                      <Badge tone="brand" className="ml-1">
                        {moreFilters}
                      </Badge>
                    )}
                  </>
                }
                popupClassName="w-72"
              >
                <div className="space-y-3 p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Balance below ($)">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        key={`below-${below}`}
                        defaultValue={below}
                        onBlur={(e) =>
                          setParam("balance_below", e.target.value.trim(), "")
                        }
                        onKeyDown={(e) =>
                          e.key === "Enter" && e.currentTarget.blur()
                        }
                      />
                    </Field>
                    <Field label="Balance above ($)">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        key={`above-${above}`}
                        defaultValue={above}
                        onBlur={(e) =>
                          setParam("balance_above", e.target.value.trim(), "")
                        }
                        onKeyDown={(e) =>
                          e.key === "Enter" && e.currentTarget.blur()
                        }
                      />
                    </Field>
                  </div>
                  <Field label="Signed in">
                    <Select
                      value={active}
                      onChange={(e) => setParam("active", e.target.value, "")}
                    >
                      <option value="">Any time</option>
                      <option value="1">In the last day</option>
                      <option value="7">In the last 7 days</option>
                      <option value="30">In the last 30 days</option>
                      <option value="90">In the last 90 days</option>
                    </Select>
                  </Field>
                  <Field label="Email">
                    <Select
                      value={verified}
                      onChange={(e) => setParam("verified", e.target.value)}
                    >
                      <option value="all">Verified or not</option>
                      <option value="yes">Verified</option>
                      <option value="no">Not verified</option>
                    </Select>
                  </Field>
                  <p className="text-xs text-muted-foreground">
                    Users without a wallet count as $0. Export uses every
                    filter.
                  </p>
                </div>
              </Popover>
              <div className={filtersActive ? "" : "col-span-2 sm:col-span-1"}>
                <Select
                  aria-label="Sort users"
                  value={sort}
                  onChange={(e) => setParam("sort", e.target.value, "newest")}
                  className="w-full sm:w-40"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </div>
              {filtersActive && (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setSearch("")
                    setParams({}, { replace: true })
                  }}
                >
                  <X /> Clear filters
                </Button>
              )}
            </div>
          </>
        }
        actions={(u) => <RowActions user={u} isAdmin={isAdmin} />}
        mobileCard={(u) => <UserCard user={u} isAdmin={isAdmin} />}
      />
    </div>
  )
}

/* -------------------------------- Rows & cards ------------------------------- */

function RoleBadge({ user }: { user: AdminUser }) {
  const r = roleOf(user)
  return r === "user" ? (
    <Badge tone="neutral">Customer</Badge>
  ) : (
    <Badge tone={r === "admin" ? "brand" : "info"}>{ROLE_LABEL[r]}</Badge>
  )
}

/** The user's spend level; the starting level (no discount) is shown quietly. */
function LevelBadge({ user }: { user: AdminUser }) {
  const discount = Number(user.level.discount_pct)
  return (
    <Badge tone={discount > 0 ? "brand" : "neutral"}>
      {user.level.name}
      {discount > 0 && ` · ${discount}%`}
    </Badge>
  )
}

/** View / Wallet / Audit. In a card they share the full width. */
function RowActions({
  user,
  isAdmin,
  stretch = false,
}: {
  user: AdminUser
  isAdmin: boolean
  stretch?: boolean
}) {
  const who = user.full_name || user.username
  const link = cn(
    buttonVariants({ variant: "outline", size: stretch ? "sm" : "xs" }),
    stretch && "flex-1"
  )
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 whitespace-nowrap",
        stretch ? "w-full" : "justify-end"
      )}
    >
      <Link
        to={`/users/${user.id}`}
        className={link}
        aria-label={`View ${who}`}
      >
        <Eye /> View
      </Link>
      <UserMenu user={user} isAdmin={isAdmin} />
      <Link
        to={`/users/${user.id}/wallet`}
        className={link}
        aria-label={`Wallet and ledger of ${who}`}
      >
        <Wallet /> Wallet
      </Link>
      {isAdmin && (
        <Link
          to={`/users/${user.id}/audit`}
          className={link}
          aria-label={`Audit trail of ${who}`}
        >
          <ShieldCheck /> Audit
        </Link>
      )}
    </div>
  )
}

/** The ⋯ menu: open the user page straight into one of its dialogs. */
function UserMenu({ user, isAdmin }: { user: AdminUser; isAdmin: boolean }) {
  const navigate = useNavigate()
  const { user: me } = useAuth()
  const perms = permissions(user, { isAdmin, uuid: me?.uuid })
  const deleted = user.deleted_at !== null
  const open = (action: string, tab = "") =>
    navigate(`/users/${user.id}${tab}?do=${action}`)
  const items = [
    perms.adjustWallet &&
      !deleted && {
        icon: Wallet,
        label: "Adjust wallet…",
        run: () => open("adjust", "/wallet"),
      },
    perms.edit && {
      icon: Pencil,
      label: "Edit details…",
      run: () => open("edit"),
    },
    perms.manageAccess &&
      !deleted && {
        icon: KeyRound,
        label: "Set a password…",
        run: () => open("password"),
      },
    user.status === "active" &&
      perms.suspend &&
      !deleted && {
        icon: Ban,
        label: "Suspend…",
        run: () => open("suspend"),
        danger: true,
      },
  ].filter(Boolean) as {
    icon: React.ElementType
    label: string
    run: () => void
    danger?: boolean
  }[]
  if (items.length === 0) return null
  return (
    <DropdownMenu
      triggerLabel={`Actions for ${user.username}`}
      triggerClassName={buttonVariants({ variant: "ghost", size: "icon-sm" })}
      trigger={<MoreHorizontal />}
    >
      {items.map((i) => (
        <MenuItem key={i.label} icon={i.icon} danger={i.danger} onClick={i.run}>
          {i.label}
        </MenuItem>
      ))}
    </DropdownMenu>
  )
}

/** A user as a card, for phones. */
function UserCard({ user, isAdmin }: { user: AdminUser; isAdmin: boolean }) {
  const facts: [string, React.ReactNode][] = [
    ["Wallet", usd(Number(user.wallet_balance?.amount ?? 0))],
    ["Orders", num(user.orders_count ?? 0)],
    [
      "Last sign-in",
      user.last_login_at ? dateTime(user.last_login_at) : "Never",
    ],
    ["Joined", dateTimeWithYear(user.created_at)],
  ]
  return (
    <div className="space-y-3">
      <Link to={`/users/${user.id}`} className="group flex items-center gap-3">
        <Avatar name={user.full_name || user.username} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium group-hover:text-primary">
            {user.full_name || `@${user.username}`}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            @{user.username} · {user.email}
          </p>
        </div>
      </Link>
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge
          status={user.status}
          tone={user.status === "active" ? "success" : "danger"}
        />
        <RoleBadge user={user} />
        <LevelBadge user={user} />
        {user.deleted_at && <Badge tone="danger">Deleted</Badge>}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg bg-muted/40 p-3 text-[13px]">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <RowActions user={user} isAdmin={isAdmin} stretch />
    </div>
  )
}
