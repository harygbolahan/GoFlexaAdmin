import * as React from "react"
import { Link, Outlet, useOutletContext, useParams } from "react-router-dom"
import {
  Ban,
  Eye,
  EyeOff,
  Layers,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Undo2,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  DropdownMenu,
  Field,
  Input,
  MenuItem,
  MenuSeparator,
  Select,
  Switch,
} from "@/components/ui/kit"
import { Modal, useConfirm } from "@/components/ui/modal"
import { ReasonDialog } from "@/components/ui/reason-dialog"
import {
  Avatar,
  DetailList,
  Mono,
  Notice,
  PageHeader,
  SectionCard,
  SubNav,
} from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import { TIERS, tierLabel, type UserTier } from "@/data/common"
import { walletBalance } from "@/data/finance"
import { ordersByUser } from "@/data/orders"
import { ROLE_LABEL, userById, type AdminUser } from "@/data/users"
import { NotFoundPage } from "@/pages/errors"
import { fullDate, fullDateTime, usd } from "@/lib/format"
import { useMockAction, usePageTitle } from "@/lib/hooks"

interface UserContext {
  user: AdminUser
  setUser: React.Dispatch<React.SetStateAction<AdminUser>>
  /** Opens the manual-adjustment dialog (admins only). */
  openAdjust: () => void
}

/** Sub-pages of /users/:id read the current user from here. */
export const useUser = () => useOutletContext<UserContext>()

export function UserDetailLayout() {
  const { id } = useParams()
  const found = id ? userById(Number(id)) : undefined
  if (!found) return <NotFoundPage />
  return <UserDetail key={found.id} initial={found} />
}

function UserDetail({ initial }: { initial: AdminUser }) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()
  const [user, setUser] = React.useState(initial)
  const [dialog, setDialog] = React.useState<
    "edit" | "tier" | "suspend" | "adjust" | null
  >(null)
  usePageTitle(user.full_name)

  const suspended = user.status === "suspended"
  const deleted = user.deleted_at !== null
  const isStaff = user.role !== "user"

  const unsuspend = async () => {
    const ok = await confirm({
      title: `Reactivate ${user.full_name}?`,
      description: "They will be able to sign in and place orders again.",
      confirmLabel: "Reactivate",
      tone: "success",
    })
    if (!ok) return
    await run({ loading: "Reactivating…", success: "User reactivated" })
    setUser((u) => ({ ...u, status: "active" }))
  }

  const resetTwoFactor = async () => {
    const ok = await confirm({
      title: "Reset two-factor authentication?",
      description: `${user.full_name} will be able to sign in with just a password until they set 2FA up again.`,
      confirmLabel: "Reset 2FA",
      tone: "warning",
    })
    if (!ok) return
    await run({ loading: "Resetting 2FA…", success: "2FA reset" })
    setUser((u) => ({ ...u, two_factor_enabled: false }))
  }

  const restore = async () => {
    await run({ loading: "Restoring…", success: "User restored" })
    setUser((u) => ({ ...u, deleted_at: null }))
  }

  const ctx: UserContext = {
    user,
    setUser,
    openAdjust: () => setDialog("adjust"),
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/users", label: "Users" }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={user.full_name} className="size-11 text-sm" />
            {user.full_name}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge
              status={user.status}
              tone={suspended ? "danger" : "success"}
            />
            <Badge tone="brand">{tierLabel(user.tier)}</Badge>
            {isStaff && <Badge tone="info">{ROLE_LABEL[user.role]}</Badge>}
            {deleted && <Badge tone="danger">Deleted</Badge>}
          </span>
        }
        description={`@${user.username} · ${user.email}`}
        actions={
          <>
            {deleted ? (
              <Button onClick={restore}>
                <Undo2 /> Restore user
              </Button>
            ) : (
              <>
                {isAdmin && (
                  <Button variant="outline" onClick={() => setDialog("adjust")}>
                    <Wallet /> Adjust wallet
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDialog("edit")}>
                  <Pencil /> Edit
                </Button>
              </>
            )}
            <DropdownMenu
              triggerLabel="More actions"
              triggerClassName="inline-flex size-9 items-center justify-center rounded-md border bg-background shadow-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              trigger={<MoreHorizontal className="size-4" />}
            >
              <MenuItem icon={Layers} onClick={() => setDialog("tier")}>
                Change tier
              </MenuItem>
              <MenuItem
                icon={ShieldOff}
                disabled={!user.two_factor_enabled}
                onClick={resetTwoFactor}
              >
                Reset 2FA
              </MenuItem>
              <MenuSeparator />
              {suspended ? (
                <MenuItem icon={ShieldCheck} onClick={unsuspend}>
                  Reactivate user
                </MenuItem>
              ) : (
                <MenuItem
                  icon={Ban}
                  danger
                  disabled={deleted || user.role === "admin"}
                  onClick={() => setDialog("suspend")}
                >
                  Suspend user
                </MenuItem>
              )}
            </DropdownMenu>
          </>
        }
      />

      {suspended && (
        <Notice tone="danger" title="This account is suspended">
          They are signed out of every device and cannot place orders.
        </Notice>
      )}
      {deleted && (
        <Notice tone="warning" title="This account was deleted">
          Deleted on {fullDate(user.deleted_at!)}. Restore it to let them sign
          in again.
        </Notice>
      )}

      <SubNav
        items={[
          { to: `/users/${user.id}`, label: "Overview", end: true },
          { to: `/users/${user.id}/wallet`, label: "Wallet" },
          {
            to: `/users/${user.id}/orders`,
            label: "Orders",
            badge: (
              <span className="rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground">
                {ordersByUser(user.id).length}
              </span>
            ),
          },
          { to: `/users/${user.id}/deposits`, label: "Deposits" },
          { to: `/users/${user.id}/audit`, label: "Audit trail" },
        ]}
      />

      <Outlet context={ctx} />

      <EditUserDialog
        open={dialog === "edit"}
        onOpenChange={(o) => !o && setDialog(null)}
        user={user}
        isAdmin={isAdmin}
        onSave={(patch) => {
          setUser((u) => ({ ...u, ...patch }))
          toast.success(
            "User updated",
            `${patch.full_name ?? user.full_name} was saved.`
          )
        }}
      />
      <TierDialog
        open={dialog === "tier"}
        onOpenChange={(o) => !o && setDialog(null)}
        user={user}
        onSave={(tier) => {
          setUser((u) => ({ ...u, tier }))
          toast.success(
            "Tier changed",
            `${user.full_name} is now ${tierLabel(tier)}.`
          )
        }}
      />
      <ReasonDialog
        open={dialog === "suspend"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Suspend ${user.full_name}?`}
        description="They are signed out everywhere and blocked from placing orders until reactivated."
        confirmLabel="Suspend user"
        tone="warning"
        optional
        reasonLabel="Reason"
        onSubmit={async () => {
          await run({ loading: "Suspending…", success: "User suspended" })
          setUser((u) => ({ ...u, status: "suspended" }))
        }}
      />
      <AdjustWalletDialog
        open={dialog === "adjust"}
        onOpenChange={(o) => !o && setDialog(null)}
        user={user}
        run={run}
      />
    </div>
  )
}

/* -------------------------------- Overview -------------------------------- */

export function UserOverviewPage() {
  const { user } = useUser()
  const [showIp, setShowIp] = React.useState(false)
  const referrer = user.referred_by ? userById(user.referred_by) : undefined
  const orders = ordersByUser(user.id)
  const spent = orders
    .filter((o) => o.refunded === null && o.status !== "failed")
    .reduce((s, o) => s + o.total_price, 0)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionCard title="Profile">
          <DetailList
            items={[
              ["Full name", user.full_name],
              ["Username", `@${user.username}`],
              [
                "Email",
                <span key="e" className="inline-flex items-center gap-2">
                  {user.email}
                  <Badge tone={user.email_verified ? "success" : "warning"}>
                    {user.email_verified ? "Verified" : "Not verified"}
                  </Badge>
                </span>,
              ],
              ["Phone", user.phone ?? "Not provided"],
              ["Role", ROLE_LABEL[user.role]],
              ["Tier", tierLabel(user.tier)],
              ["Joined", fullDateTime(user.created_at)],
              [
                "Referred by",
                referrer ? (
                  <Link
                    key="r"
                    to={`/users/${referrer.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {referrer.full_name}
                  </Link>
                ) : (
                  "Nobody"
                ),
              ],
              [
                "Referral code",
                <Mono key="c" copy>
                  {user.referral_code}
                </Mono>,
              ],
              [
                "Imported from",
                user.legacy_source ? (
                  <Badge key="l" tone="info">
                    {user.legacy_source}
                  </Badge>
                ) : (
                  "Signed up here"
                ),
              ],
            ]}
          />
        </SectionCard>

        <SectionCard title="Security and access">
          <DetailList
            items={[
              [
                "Two-factor authentication",
                <Badge
                  key="t"
                  tone={user.two_factor_enabled ? "success" : "neutral"}
                >
                  {user.two_factor_enabled ? "On" : "Off"}
                </Badge>,
              ],
              [
                "Last sign-in",
                user.last_login_at ? fullDateTime(user.last_login_at) : "Never",
              ],
              [
                "Last sign-in IP",
                user.last_login_ip ? (
                  <span key="ip" className="inline-flex items-center gap-1.5">
                    <code className="font-mono text-[12px]">
                      {showIp ? user.last_login_ip : "•••.•••.•••.•••"}
                    </code>
                    <button
                      type="button"
                      aria-label={
                        showIp ? "Hide IP address" : "Show IP address"
                      }
                      onClick={() => setShowIp((s) => !s)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {showIp ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                    </button>
                  </span>
                ) : (
                  "—"
                ),
              ],
              [
                "Daily spend limit",
                user.daily_limit_usd === null
                  ? "Uses the global limit"
                  : usd(user.daily_limit_usd),
              ],
            ]}
          />
        </SectionCard>
      </div>

      <div className="space-y-4">
        <SectionCard title="Wallet">
          <p className="font-heading text-3xl font-semibold">
            {usd(walletBalance(user.id))}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Current balance
          </p>
          <Link
            to={`/users/${user.id}/wallet`}
            className="mt-3 inline-block text-[13px] font-medium text-primary hover:underline"
          >
            View ledger
          </Link>
        </SectionCard>
        <SectionCard title="Activity">
          <DetailList
            items={[
              ["Orders", orders.length],
              ["Total spent", usd(spent)],
              ["Last order", orders[0] ? fullDate(orders[0].created_at) : "—"],
            ]}
          />
        </SectionCard>
      </div>
    </div>
  )
}

/* --------------------------------- Dialogs -------------------------------- */

function EditUserDialog({
  open,
  onOpenChange,
  user,
  isAdmin,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUser
  isAdmin: boolean
  onSave: (patch: Partial<AdminUser>) => void
}) {
  const [session, setSession] = React.useState(0)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession((s) => s + 1)
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Edit user"
      description="Tier and status have their own actions."
      icon={Pencil}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="edit-user-form">
            Save changes
          </Button>
        </>
      }
    >
      <EditUserForm
        key={session}
        user={user}
        isAdmin={isAdmin}
        onSave={(patch) => {
          onSave(patch)
          onOpenChange(false)
        }}
      />
    </Modal>
  )
}

function EditUserForm({
  user,
  isAdmin,
  onSave,
}: {
  user: AdminUser
  isAdmin: boolean
  onSave: (patch: Partial<AdminUser>) => void
}) {
  const [name, setName] = React.useState(user.full_name)
  const [username, setUsername] = React.useState(user.username)
  const [email, setEmail] = React.useState(user.email)
  const [phone, setPhone] = React.useState(user.phone ?? "")
  const [limit, setLimit] = React.useState(
    user.daily_limit_usd?.toString() ?? ""
  )
  const [assistant, setAssistant] = React.useState(user.role === "assistant")
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  return (
    <form
      id="edit-user-form"
      noValidate
      className="space-y-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        const found: Record<string, string> = {}
        if (name.trim().length < 2) found.name = "At least 2 characters."
        if (!/^[a-z0-9_]{3,30}$/i.test(username))
          found.username = "3-30 letters, numbers or underscores."
        if (!/^\S+@\S+\.\S+$/.test(email)) found.email = "Enter a valid email."
        if (phone && !/^\+?[0-9]{7,15}$/.test(phone))
          found.phone = "7-15 digits, optional leading +."
        if (limit && (Number.isNaN(Number(limit)) || Number(limit) < 0))
          found.limit = "Enter an amount in USD, or leave empty."
        setErrors(found)
        if (Object.keys(found).length) return
        onSave({
          full_name: name.trim(),
          username,
          email,
          phone: phone || null,
          daily_limit_usd: limit ? Number(limit) : null,
          ...(isAdmin && user.role !== "admin"
            ? { role: assistant ? ("assistant" as const) : ("user" as const) }
            : {}),
        })
      }}
    >
      <Field label="Full name" error={errors.name}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(errors.name)}
          autoFocus
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Username" error={errors.username}>
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={Boolean(errors.username)}
          />
        </Field>
        <Field label="Phone" error={errors.phone}>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+2348012345678"
            aria-invalid={Boolean(errors.phone)}
          />
        </Field>
      </div>
      <Field label="Email" error={errors.email}>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={Boolean(errors.email)}
        />
      </Field>
      <Field
        label="Daily spend limit (USD)"
        error={errors.limit}
        hint="Leave empty to use the global limit from Settings."
      >
        <Input
          inputMode="decimal"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          aria-invalid={Boolean(errors.limit)}
        />
      </Field>
      {isAdmin && user.role !== "admin" && (
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Assistant access</p>
            <p className="text-[13px] text-muted-foreground">
              Lets them work on orders, deposits, users and support.
            </p>
          </div>
          <Switch
            label="Assistant access"
            checked={assistant}
            onCheckedChange={setAssistant}
          />
        </div>
      )}
    </form>
  )
}

function TierDialog({
  open,
  onOpenChange,
  user,
  onSave,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUser
  onSave: (tier: UserTier) => void
}) {
  const [tier, setTier] = React.useState<UserTier>(user.tier)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTier(user.tier)
  }
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Change tier"
      description="Tier decides which markup applies to their purchases. No charge is made."
      icon={Layers}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={tier === user.tier}
            onClick={() => {
              onSave(tier)
              onOpenChange(false)
            }}
          >
            Change tier
          </Button>
        </>
      }
    >
      <div className="pb-2">
        <Field label="Tier">
          <Select
            value={tier}
            onChange={(e) => setTier(e.target.value as UserTier)}
          >
            {TIERS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}

function AdjustWalletDialog({
  open,
  onOpenChange,
  user,
  run,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUser
  run: ReturnType<typeof useMockAction>
}) {
  const [amount, setAmount] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setAmount("")
      setError(undefined)
    }
  }
  const value = Number(amount)

  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adjust wallet"
      description={`Credit or debit ${user.full_name}'s wallet. Current balance ${usd(walletBalance(user.id))}. Recorded in the ledger and audit log.`}
      confirmLabel="Apply adjustment"
      tone="warning"
      onSubmit={async () => {
        if (!amount.trim() || Number.isNaN(value) || value === 0) {
          setError("Enter a non-zero amount. Use a minus sign to debit.")
          throw new Error("invalid amount")
        }
        await run({
          loading: "Posting adjustment…",
          success: `${value > 0 ? "Credited" : "Debited"} ${usd(Math.abs(value))}`,
        })
      }}
    >
      <Field
        label="Amount (USD)"
        error={error}
        hint="Positive credits the wallet, negative debits it."
      >
        <Input
          inputMode="decimal"
          placeholder="e.g. 5.00 or -2.50"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value)
            setError(undefined)
          }}
          aria-invalid={Boolean(error)}
        />
      </Field>
    </ReasonDialog>
  )
}
