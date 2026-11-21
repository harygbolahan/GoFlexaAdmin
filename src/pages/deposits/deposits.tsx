import * as React from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Eye, MoreHorizontal, RefreshCw, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, DropdownMenu, MenuItem, Select } from "@/components/ui/kit"
import { DataTable, SearchBox, type Column } from "@/components/ui/data-table"
import {
  DetailList,
  JsonBlock,
  Mono,
  Notice,
  PageHeader,
  SectionCard,
  UserCell,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useAuth } from "@/auth/auth"
import { humanize } from "@/data/common"
import {
  DEPOSIT_STATUSES,
  DEPOSITS,
  depositById,
  type Deposit,
} from "@/data/finance"
import { userById } from "@/data/users"
import { NotFoundPage } from "@/pages/errors"
import { dateTime, fullDateTime, money, usd } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

export function DepositsListPage() {
  usePageTitle("Deposits")
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const q = params.get("q") ?? ""
  const status = params.get("status") ?? "all"
  const gateway = params.get("gateway") ?? "all"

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
    return DEPOSITS.filter((d) => {
      if (status !== "all" && d.status !== status) return false
      if (gateway !== "all" && d.gateway !== gateway) return false
      if (!needle) return true
      const u = userById(d.user_id)
      return [
        d.gateway_reference,
        d.uuid,
        u?.full_name ?? "",
        u?.email ?? "",
      ].some((v) => v.toLowerCase().includes(needle))
    })
  }, [q, status, gateway])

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
            {d.network ? ` · ${d.network}` : ""}
          </p>
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: (d) => <UserCell id={d.user_id} />,
    },
    {
      id: "requested",
      header: "Requested",
      align: "right",
      sortValue: (d) => d.requested_amount,
      cell: (d) => (
        <span className="tabular-nums">{usd(d.requested_amount)}</span>
      ),
    },
    {
      id: "credited",
      header: "Credited",
      align: "right",
      sortValue: (d) => d.credited ?? -1,
      cell: (d) => (
        <span className="font-medium tabular-nums">
          {d.credited === null ? "—" : usd(d.credited)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (d) => d.status,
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

  const filtersActive = q !== "" || status !== "all" || gateway !== "all"

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposits"
        description="Wallet funding through Cryptomus and Bachs."
      />
      <DataTable
        rows={rows}
        columns={columns}
        getKey={(d) => d.id}
        initialSort={{ id: "date", dir: "desc" }}
        minWidth={860}
        caption="Deposits"
        empty={{
          title: "No deposits match",
          description: "Try a different search or clear the filters.",
        }}
        toolbar={
          <>
            <SearchBox
              value={q}
              onChange={(v) => setParam("q", v)}
              placeholder="Search reference or customer"
            />
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setParam("status", e.target.value)}
              className="w-44"
            >
              <option value="all">All statuses</option>
              {DEPOSIT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by gateway"
              value={gateway}
              onChange={(e) => setParam("gateway", e.target.value)}
              className="w-40"
            >
              <option value="all">All gateways</option>
              <option value="cryptomus">Cryptomus</option>
              <option value="bachs">Bachs</option>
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
        actions={(d) => (
          <DropdownMenu
            triggerLabel={`Actions for ${d.gateway_reference}`}
            triggerClassName={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
            })}
            trigger={<MoreHorizontal />}
          >
            <MenuItem icon={Eye} onClick={() => navigate(`/deposits/${d.id}`)}>
              View deposit
            </MenuItem>
          </DropdownMenu>
        )}
      />
    </div>
  )
}

export function DepositDetailPage() {
  const { id } = useParams()
  const found = id ? depositById(Number(id)) : undefined
  if (!found) return <NotFoundPage />
  return <DepositDetail key={found.id} initial={found} />
}

function DepositDetail({ initial }: { initial: Deposit }) {
  const { isAdmin } = useAuth()
  const run = useMockAction()
  const [deposit, setDeposit] = React.useState(initial)
  usePageTitle(`Deposit ${deposit.gateway_reference}`)

  const canReverify =
    isAdmin &&
    ["pending", "needs_review", "underpaid", "expired", "failed"].includes(
      deposit.status
    )

  const reverify = async () => {
    await run({
      loading: "Asking the gateway…",
      success: "Re-checked with the gateway",
    })
    setDeposit((d) => ({ ...d, last_checked_at: new Date().toISOString() }))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/deposits", label: "Deposits" }}
        title={deposit.gateway_reference}
        meta={<StatusBadge status={deposit.status} />}
        description={`${deposit.gateway === "cryptomus" ? "Cryptomus" : "Bachs"} deposit created ${dateTime(deposit.created_at)}`}
        actions={
          isAdmin ? (
            <Button
              variant="outline"
              disabled={!canReverify}
              onClick={reverify}
            >
              <RefreshCw /> Re-verify with gateway
            </Button>
          ) : undefined
        }
      />

      {deposit.status === "needs_review" && (
        <Notice tone="warning" title="Needs review">
          A gateway notification could not be trusted (signature mismatch).
          Re-verify with the gateway before crediting anything.
        </Notice>
      )}
      {deposit.status === "underpaid" && (
        <Notice tone="warning" title="Underpaid">
          The customer sent{" "}
          {money(deposit.paid_amount ?? 0, deposit.paid_currency ?? "USD")}{" "}
          against {usd(deposit.requested_amount)} requested. What was received
          has been credited.
        </Notice>
      )}
      {!isAdmin && (
        <Notice title="Assistant access">
          Re-verifying with the gateway is limited to admins.
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionCard title="Payment">
            <DetailList
              items={[
                ["Status", <StatusBadge key="s" status={deposit.status} />],
                [
                  "Gateway",
                  <span key="g" className="capitalize">
                    {deposit.gateway}
                  </span>,
                ],
                ["Requested", usd(deposit.requested_amount)],
                [
                  "Paid",
                  deposit.paid_amount === null
                    ? "—"
                    : money(
                        deposit.paid_amount,
                        deposit.paid_currency ?? "USD"
                      ),
                ],
                ["Fee", deposit.fee === null ? "—" : usd(deposit.fee)],
                [
                  "Credited to wallet",
                  <span
                    key="c"
                    className={cn(
                      "font-semibold",
                      deposit.credited && "text-success"
                    )}
                  >
                    {deposit.credited === null
                      ? "Not credited"
                      : usd(deposit.credited)}
                  </span>,
                ],
                ["Network", deposit.network ?? "—"],
                [
                  "Address",
                  deposit.address ? (
                    <Mono key="a" copy>
                      {deposit.address}
                    </Mono>
                  ) : (
                    "—"
                  ),
                ],
                ["Expires", fullDateTime(deposit.expires_at)],
                [
                  "Last checked",
                  deposit.last_checked_at
                    ? fullDateTime(deposit.last_checked_at)
                    : "—",
                ],
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Gateway events"
            description="Every webhook received for this deposit, newest last. Signatures are verified before anything is credited."
          >
            <ol className="space-y-4">
              {deposit.events.map((e) => (
                <li key={e.id} className="rounded-xl border p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono text-[12px] font-semibold">
                        {e.event_type}
                      </code>
                      <Badge tone={e.signature_valid ? "success" : "danger"}>
                        {e.signature_valid
                          ? "Signature valid"
                          : "Signature invalid"}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {dateTime(e.created_at)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">
                    Result: {e.result} · from {e.ip}
                  </p>
                  <JsonBlock value={e.payload} className="mt-2.5 max-h-40" />
                </li>
              ))}
            </ol>
          </SectionCard>
        </div>

        <div className="space-y-4">
          <SectionCard title="Customer">
            <UserCell id={deposit.user_id} />
          </SectionCard>
          <SectionCard title="References">
            <DetailList
              items={[
                [
                  "Gateway reference",
                  <Mono key="r" copy>
                    {deposit.gateway_reference}
                  </Mono>,
                ],
                [
                  "Gateway status",
                  <Mono key="p">{deposit.provider_status}</Mono>,
                ],
                [
                  "Ledger entry",
                  deposit.ledger_reference ? (
                    <Link
                      key="l"
                      to={`/users/${deposit.user_id}/wallet`}
                      className="font-mono text-[12px] text-primary hover:underline"
                    >
                      {deposit.ledger_reference}
                    </Link>
                  ) : (
                    "None"
                  ),
                ],
                [
                  "Deposit UUID",
                  <Mono key="u" copy>
                    {deposit.uuid}
                  </Mono>,
                ],
              ]}
            />
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
