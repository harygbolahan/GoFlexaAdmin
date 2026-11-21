import * as React from "react"
import {
  Ban,
  Loader2,
  MoreHorizontal,
  PlusCircle,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Modal, useConfirm } from "@/components/ui/modal"
import { useToast } from "@/components/ui/toast"
import {
  Badge,
  type BadgeTone,
  Card,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  MenuSeparator,
  Textarea,
} from "@/components/ui/kit"
import { SectionTitle } from "@/components/sections/overview"
import {
  type AdminUser,
  USERS,
  type UserStatus,
  type UserTier,
} from "@/data/mock"
import { initials, shortDate, usd } from "@/lib/format"

const STATUS_TONE: Record<UserStatus, BadgeTone> = {
  active: "success",
  pending: "warning",
  suspended: "danger",
}
const TIER_TONE: Record<UserTier, BadgeTone> = {
  Starter: "neutral",
  Pro: "brand",
  Reseller: "info",
}
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const MAX_FUND = 5000

export function UsersSection() {
  const toast = useToast()
  const confirm = useConfirm()
  const [users, setUsers] = React.useState<AdminUser[]>(USERS)
  const [fundTarget, setFundTarget] = React.useState<AdminUser | null>(null)

  const patch = (id: string, change: Partial<AdminUser>) =>
    setUsers((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)))

  const toggleSuspend = async (u: AdminUser) => {
    const suspending = u.status !== "suspended"
    const ok = await confirm({
      title: suspending ? `Suspend ${u.name}?` : `Reactivate ${u.name}?`,
      description: suspending
        ? "They will be signed out and blocked from placing orders until reactivated."
        : "They will be able to sign in and place orders again.",
      confirmLabel: suspending ? "Suspend user" : "Reactivate",
      tone: suspending ? "warning" : "success",
      onConfirm: () => wait(700),
    })
    if (!ok) return
    patch(u.id, { status: suspending ? "suspended" : "active" })
    if (suspending)
      toast.warning("User suspended", `${u.name} can no longer place orders.`)
    else toast.success("User reactivated", `${u.name} has full access again.`)
  }

  const remove = async (u: AdminUser) => {
    const ok = await confirm({
      title: `Delete ${u.name}?`,
      description:
        "Their account, wallet history and API keys are permanently removed. This cannot be undone.",
      confirmLabel: "Delete forever",
      tone: "danger",
      requireText: "DELETE",
      onConfirm: () => wait(900),
    })
    if (!ok) return
    setUsers((list) => list.filter((x) => x.id !== u.id))
    toast.error("User deleted", `${u.name} was removed.`)
  }

  return (
    <section id="users" className="scroll-mt-24 space-y-5">
      <SectionTitle
        title="Users"
        description="Manage accounts, wallets and access."
      />

      <Card className="overflow-hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {["User", "Tier", "Wallet", "Orders", "Status", "Joined"].map(
                  (h) => (
                    <th
                      key={h}
                      scope="col"
                      className="px-4 py-2.5 text-left font-medium"
                    >
                      {h}
                    </th>
                  )
                )}
                <th scope="col" className="w-12 px-4 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground dark:bg-accent dark:text-primary">
                        {initials(u.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{u.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {u.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={TIER_TONE[u.tier]}>{u.tier}</Badge>
                  </td>
                  <td className="px-4 py-3 font-medium tabular-nums">
                    {usd(u.balance)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">
                    {u.orders}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={STATUS_TONE[u.status]}
                      dot
                      className="capitalize"
                    >
                      {u.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                    {shortDate(u.joined)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DropdownMenu
                      triggerLabel={`Actions for ${u.name}`}
                      triggerClassName={buttonVariants({
                        variant: "ghost",
                        size: "icon-sm",
                      })}
                      trigger={<MoreHorizontal />}
                    >
                      <MenuItem icon={Wallet} onClick={() => setFundTarget(u)}>
                        Fund wallet
                      </MenuItem>
                      <MenuItem
                        icon={u.status === "suspended" ? ShieldCheck : Ban}
                        onClick={() => toggleSuspend(u)}
                      >
                        {u.status === "suspended" ? "Reactivate" : "Suspend"}
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem icon={Trash2} danger onClick={() => remove(u)}>
                        Delete user
                      </MenuItem>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">
              No users left in this sample.
            </p>
          )}
        </div>
      </Card>

      <FundWalletModal
        user={fundTarget}
        onClose={() => setFundTarget(null)}
        onFunded={(u, amount) => {
          patch(u.id, { balance: Math.round((u.balance + amount) * 100) / 100 })
          toast.success("Wallet funded", `${usd(amount)} added to ${u.name}.`)
        }}
      />
    </section>
  )
}

/* ------------------------- Fund wallet (form modal) ------------------------ */

function FundWalletModal({
  user,
  onClose,
  onFunded,
}: {
  user: AdminUser | null
  onClose: () => void
  onFunded: (user: AdminUser, amount: number) => void
}) {
  // Keep the last user while the exit animation plays, and give every opening a fresh form.
  const [prev, setPrev] = React.useState<AdminUser | null>(null)
  const [shown, setShown] = React.useState<AdminUser | null>(null)
  const [session, setSession] = React.useState(0)
  const [saving, setSaving] = React.useState(false)
  if (user !== prev) {
    setPrev(user)
    if (user) {
      setShown(user)
      setSession((s) => s + 1)
      setSaving(false)
    }
  }

  const submit = async (amount: number) => {
    if (!user) return
    setSaving(true)
    await wait(800)
    onFunded(user, amount)
    onClose()
  }

  return (
    <Modal
      open={user !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Fund wallet"
      description={
        shown
          ? `Credit ${shown.name}'s wallet. Current balance ${usd(shown.balance)}.`
          : undefined
      }
      icon={PlusCircle}
      tone="success"
      size="sm"
      locked={saving}
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="fund-wallet-form" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Add funds
          </Button>
        </>
      }
    >
      <FundForm key={session} onSubmit={submit} />
    </Modal>
  )
}

function FundForm({ onSubmit }: { onSubmit: (amount: number) => void }) {
  const [amount, setAmount] = React.useState("")
  const [note, setNote] = React.useState("")
  const [error, setError] = React.useState<string>()

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const value = Number(amount)
    if (!amount.trim() || Number.isNaN(value))
      return setError("Enter an amount in USD.")
    if (value <= 0) return setError("Amount must be greater than zero.")
    if (value > MAX_FUND)
      return setError(`Manual credits are capped at ${usd(MAX_FUND)}.`)
    setError(undefined)
    onSubmit(value)
  }

  return (
    <form
      id="fund-wallet-form"
      onSubmit={submit}
      noValidate
      className="space-y-4 pb-2"
    >
      <Field
        label="Amount (USD)"
        error={error}
        hint="Appears in the user's wallet history as a manual credit."
      >
        <Input
          inputMode="decimal"
          placeholder="0.00"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
            setError(undefined)
          }}
          aria-invalid={Boolean(error)}
          autoFocus
        />
      </Field>
      <Field label="Internal note (optional)">
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Compensation for failed order GF-10487"
        />
      </Field>
    </form>
  )
}
