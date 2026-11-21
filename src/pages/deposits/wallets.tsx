import * as React from "react"
import { useNavigate } from "react-router-dom"
import { Eye, MoreHorizontal, Scale } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, DropdownMenu, MenuItem } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import { useConfirm } from "@/components/ui/modal"
import { PageHeader, UserCell } from "@/components/ui/page"
import { LEDGER, walletBalance } from "@/data/finance"
import { USERS, type AdminUser } from "@/data/users"
import { dateTime, usd } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

export function WalletsPage() {
  usePageTitle("Wallets")
  const navigate = useNavigate()
  const run = useMockAction()
  const confirm = useConfirm()
  const [q, setQ] = React.useState("")

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    return USERS.filter(
      (u) => u.role === "user" || walletBalance(u.id) > 0
    ).filter(
      (u) =>
        !needle ||
        u.full_name.toLowerCase().includes(needle) ||
        u.email.toLowerCase().includes(needle)
    )
  }, [q])

  const liability = USERS.reduce((s, u) => s + walletBalance(u.id), 0)
  const funded = USERS.filter((u) => walletBalance(u.id) > 0).length

  const lastMove = (id: number) =>
    LEDGER.filter((e) => e.user_id === id).at(-1)?.created_at

  const reconcile = async () => {
    const ok = await confirm({
      title: "Reconcile all wallets?",
      description:
        "Every balance is recomputed from the ledger and compared with the stored balance. Differences are reported, nothing is changed.",
      confirmLabel: "Run reconciliation",
    })
    if (!ok) return
    await run({
      loading: "Reconciling wallets…",
      success: "All wallets match their ledgers",
    })
  }

  const columns: Column<AdminUser>[] = [
    { id: "user", header: "Customer", cell: (u) => <UserCell id={u.id} /> },
    {
      id: "balance",
      header: "Balance",
      align: "right",
      sortValue: (u) => walletBalance(u.id),
      cell: (u) => (
        <span className="font-medium tabular-nums">
          {usd(walletBalance(u.id))}
        </span>
      ),
    },
    {
      id: "limit",
      header: "Daily limit",
      align: "right",
      cell: (u) => (
        <span className="text-muted-foreground tabular-nums">
          {u.daily_limit_usd === null ? "Global" : usd(u.daily_limit_usd)}
        </span>
      ),
    },
    {
      id: "last",
      header: "Last movement",
      sortValue: (u) => lastMove(u.id) ?? "",
      cell: (u) => {
        const at = lastMove(u.id)
        return (
          <span className="whitespace-nowrap text-muted-foreground">
            {at ? dateTime(at) : "—"}
          </span>
        )
      },
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallets"
        description="Customer balances, built from an append-only ledger."
        actions={
          <Button variant="outline" onClick={reconcile}>
            <Scale /> Reconcile wallets
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-5">
          <p className="text-[13px] text-muted-foreground">
            Total customer balances
          </p>
          <p className="mt-2 font-heading text-2xl font-semibold">
            {usd(liability)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            What you owe customers if everyone withdrew.
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] text-muted-foreground">Funded wallets</p>
          <p className="mt-2 font-heading text-2xl font-semibold">{funded}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Customers with a balance above zero.
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] text-muted-foreground">Ledger entries</p>
          <p className="mt-2 font-heading text-2xl font-semibold">
            {LEDGER.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Every movement is a row; none are edited.
          </p>
        </Card>
      </div>

      <DataTable
        rows={rows}
        columns={columns}
        getKey={(u) => u.id}
        initialSort={{ id: "balance", dir: "desc" }}
        minWidth={700}
        caption="Wallets"
        empty={{ title: "No wallets match" }}
        toolbar={
          <SearchBox value={q} onChange={setQ} placeholder="Search customer" />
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
            <MenuItem
              icon={Eye}
              onClick={() => navigate(`/users/${u.id}/wallet`)}
            >
              View ledger
            </MenuItem>
          </DropdownMenu>
        )}
      />
    </div>
  )
}
