import * as React from "react"
import {
  Link,
  Outlet,
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from "react-router-dom"
import {
  Ban,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Mail,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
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
import { ApiError, errorMessage, fieldErrors } from "@/lib/api/client"
import {
  adjustWallet,
  changeTier,
  deleteUser,
  getUser,
  grantAdmin,
  listUsers,
  permissions,
  resetTwoFactor,
  restoreUser,
  revokeAdmin,
  roleOf,
  ROLE_LABEL,
  sendPasswordReset,
  setPassword,
  signOutUser,
  suspendUser,
  TIER_LABEL,
  TIERS,
  unsuspendUser,
  updateUser,
  type AdminUserDetail,
  type UserPatch,
  type UserTier,
} from "@/lib/api/users"
import { DeveloperTokensCard } from "@/pages/users/developer-tokens"
import { NotFoundPage } from "@/pages/errors"
import { fullDate, fullDateTime, usd } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

type Perms = ReturnType<typeof permissions>

interface UserContext {
  user: AdminUserDetail
  perms: Perms
  /** Re-reads the user after a change made elsewhere (e.g. a wallet adjustment). */
  reload: () => void
  /** Opens the manual-adjustment dialog (admins only). */
  openAdjust: () => void
}

/** Sub-pages of /users/:id read the current user from here. */
export const useUser = () => useOutletContext<UserContext>()

const displayName = (u: { full_name: string; username: string }) =>
  u.full_name || `@${u.username}`

export function UserDetailLayout() {
  const { id } = useParams()
  const userId = Number(id)
  const [user, setUser] = React.useState<AdminUserDetail | null>(null)
  const [error, setError] = React.useState<unknown>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    if (!Number.isInteger(userId) || userId < 1) return
    const ctrl = new AbortController()
    getUser(userId, ctrl.signal)
      .then((u) => {
        setUser(u)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(err))
    return () => ctrl.abort()
  }, [userId, version])

  const reload = React.useCallback(() => setVersion((v) => v + 1), [])

  if (!Number.isInteger(userId) || userId < 1) return <NotFoundPage />
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
  if (!user || user.id !== userId) {
    return error ? (
      <Notice tone="danger" title="Couldn't load this user">
        {errorMessage(error)}{" "}
        <button
          type="button"
          onClick={reload}
          className="font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </Notice>
    ) : (
      <div className="flex justify-center py-20">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }

  return <UserDetail user={user} reload={reload} />
}

/** Dialogs a link can open with ?do=. */
export const OPENABLE = [
  "edit",
  "tier",
  "suspend",
  "adjust",
  "password",
] as const

type DialogName =
  | "edit"
  | "tier"
  | "suspend"
  | "adjust"
  | "delete"
  | "password"
  | "admin"
  | null

function UserDetail({
  user,
  reload,
}: {
  user: AdminUserDetail
  reload: () => void
}) {
  const { isAdmin, user: me } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const [dialog, setDialog] = React.useState<DialogName>(null)
  const [params, setParams] = useSearchParams()
  usePageTitle(displayName(user))

  // ?do=<dialog> (from a list row's menu) opens that dialog once.
  const requested = params.get("do")
  const [handled, setHandled] = React.useState<string | null>(null)
  if (requested && requested !== handled) {
    setHandled(requested)
    if ((OPENABLE as readonly string[]).includes(requested))
      setDialog(requested as DialogName)
  }
  React.useEffect(() => {
    if (!requested) return
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete("do")
        return next
      },
      { replace: true }
    )
  }, [requested, setParams])

  const perms = permissions(user, { isAdmin, uuid: me?.uuid })
  const role = roleOf(user)
  const suspended = user.status === "suspended"
  const deleted = user.deleted_at !== null
  const name = displayName(user)
  const close = (o: boolean) => !o && setDialog(null)

  /** Runs an action inside a confirm dialog, with a toast either way. */
  const confirmed = async (
    options: Parameters<typeof confirm>[0],
    action: () => Promise<unknown>,
    success: string
  ) => {
    await confirm({
      ...options,
      onConfirm: async () => {
        try {
          await action()
          toast.success(success)
          reload()
        } catch (err) {
          toast.error("That didn't work", errorMessage(err))
          throw err
        }
      },
    })
  }

  const unsuspend = () =>
    confirmed(
      {
        title: `Reactivate ${name}?`,
        description: "They will be able to sign in and place orders again.",
        confirmLabel: "Reactivate",
        tone: "success",
      },
      () => unsuspendUser(user.id),
      "User reactivated"
    )

  const resetTwoFa = () =>
    confirmed(
      {
        title: "Reset two-factor authentication?",
        description: `${name} will be able to sign in with just a password until they set 2FA up again.`,
        confirmLabel: "Reset 2FA",
        tone: "warning",
      },
      () => resetTwoFactor(user.id),
      "2FA reset"
    )

  const restore = () =>
    confirmed(
      {
        title: `Restore ${name}?`,
        description:
          "They can sign in again, with their wallet and history as they were.",
        confirmLabel: "Restore user",
        tone: "success",
      },
      () => restoreUser(user.id),
      "User restored"
    )

  const sendReset = () =>
    confirmed(
      {
        title: "Send a password reset code?",
        description: `We'll email a reset code to ${user.email}. Their current password keeps working until they use it.`,
        confirmLabel: "Send code",
      },
      () => sendPasswordReset(user.id),
      "Reset code sent"
    )

  const signOut = () =>
    confirmed(
      {
        title: `Sign ${name} out everywhere?`,
        description:
          "Every app session ends and they must sign in again. Developer API tokens keep working.",
        confirmLabel: "Sign out everywhere",
        tone: "warning",
      },
      () => signOutUser(user.id),
      "Signed out everywhere"
    )

  const hasMenu =
    perms.changeTier ||
    perms.resetTwoFactor ||
    perms.manageAccess ||
    perms.manageAdmin ||
    (suspended ? perms.unsuspend : perms.suspend) ||
    perms.delete

  /** Every action this staff member may take, in the order the desktop row shows them. */
  const desktopActions: {
    key: string
    label: string
    icon: React.ElementType
    onClick: () => void
    tone?: "primary" | "danger"
    disabled?: boolean
    disabledReason?: string
  }[] = []
  if (deleted) {
    if (perms.restore) {
      desktopActions.push({
        key: "restore",
        label: "Restore user",
        icon: Undo2,
        onClick: restore,
        tone: "primary",
      })
    }
  } else {
    if (perms.edit) {
      desktopActions.push({
        key: "edit",
        label: "Edit",
        icon: Pencil,
        onClick: () => setDialog("edit"),
      })
    }
    if (perms.adjustWallet) {
      desktopActions.push({
        key: "adjust",
        label: "Adjust wallet",
        icon: Wallet,
        onClick: () => setDialog("adjust"),
      })
    }
  }
  if (perms.changeTier) {
    desktopActions.push({
      key: "tier",
      label: "Change tier",
      icon: Layers,
      onClick: () => setDialog("tier"),
    })
  }
  if (perms.resetTwoFactor) {
    desktopActions.push({
      key: "2fa",
      label: "Reset 2FA",
      icon: ShieldOff,
      onClick: resetTwoFa,
      disabled: !user.two_factor_enabled,
      disabledReason: "2FA is off for this user",
    })
  }
  if (perms.manageAccess && !deleted) {
    desktopActions.push(
      {
        key: "password",
        label: "Set password",
        icon: KeyRound,
        onClick: () => setDialog("password"),
      },
      {
        key: "reset",
        label: "Send reset code",
        icon: Mail,
        onClick: sendReset,
        disabled: suspended,
        disabledReason: "Reactivate the account first",
      },
      {
        key: "signout",
        label: "Sign out everywhere",
        icon: LogOut,
        onClick: signOut,
      }
    )
  }
  if (perms.manageAdmin && !deleted) {
    desktopActions.push({
      key: "admin",
      label: role === "admin" ? "Remove admin access" : "Make admin",
      icon: Crown,
      onClick: () => setDialog("admin"),
      disabled: role !== "admin" && suspended,
      disabledReason: "Reactivate the account first",
    })
  }
  if (suspended) {
    if (perms.unsuspend) {
      desktopActions.push({
        key: "unsuspend",
        label: "Reactivate",
        icon: ShieldCheck,
        onClick: unsuspend,
      })
    }
  } else if (perms.suspend && !deleted) {
    desktopActions.push({
      key: "suspend",
      label: "Suspend",
      icon: Ban,
      onClick: () => setDialog("suspend"),
      tone: "danger",
    })
  }
  if (perms.delete) {
    desktopActions.push({
      key: "delete",
      label: "Delete",
      icon: Trash2,
      onClick: () => setDialog("delete"),
      tone: "danger",
    })
  }

  const ctx: UserContext = {
    user,
    perms,
    reload,
    openAdjust: () => setDialog("adjust"),
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: "/users", label: "Users" }}
        title={
          <span className="flex items-center gap-3">
            <Avatar
              name={user.full_name || user.username}
              className="size-11 text-sm"
            />
            {name}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusBadge
              status={user.status}
              tone={suspended ? "danger" : "success"}
            />
            <Badge tone="brand">{TIER_LABEL[user.tier]}</Badge>
            {role !== "user" && <Badge tone="info">{ROLE_LABEL[role]}</Badge>}
            {deleted && <Badge tone="danger">Deleted</Badge>}
          </span>
        }
        description={`@${user.username} · ${user.email}`}
        actions={
          // Phones and tablets: two buttons and a menu. Desktop lists every action above the tabs.
          <div className="flex flex-wrap items-center gap-2 lg:hidden">
            {deleted ? (
              perms.restore && (
                <Button onClick={restore}>
                  <Undo2 /> Restore user
                </Button>
              )
            ) : (
              <>
                {perms.adjustWallet && (
                  <Button variant="outline" onClick={() => setDialog("adjust")}>
                    <Wallet /> Adjust wallet
                  </Button>
                )}
                {perms.edit && (
                  <Button variant="outline" onClick={() => setDialog("edit")}>
                    <Pencil /> Edit
                  </Button>
                )}
              </>
            )}
            {hasMenu && (
              <DropdownMenu
                triggerLabel="More actions"
                triggerClassName="inline-flex size-9 items-center justify-center rounded-md border bg-background shadow-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                trigger={<MoreHorizontal className="size-4" />}
              >
                {perms.changeTier && (
                  <MenuItem icon={Layers} onClick={() => setDialog("tier")}>
                    Change tier
                  </MenuItem>
                )}
                {perms.resetTwoFactor && (
                  <MenuItem
                    icon={ShieldOff}
                    disabled={!user.two_factor_enabled}
                    onClick={resetTwoFa}
                  >
                    Reset 2FA
                  </MenuItem>
                )}
                {perms.manageAccess && !deleted && (
                  <>
                    <MenuSeparator />
                    <MenuItem
                      icon={KeyRound}
                      onClick={() => setDialog("password")}
                    >
                      Set a new password
                    </MenuItem>
                    <MenuItem
                      icon={Mail}
                      disabled={suspended}
                      onClick={sendReset}
                    >
                      Send password reset code
                    </MenuItem>
                    <MenuItem icon={LogOut} onClick={signOut}>
                      Sign out everywhere
                    </MenuItem>
                  </>
                )}
                {perms.manageAdmin && !deleted && (
                  <>
                    <MenuSeparator />
                    <MenuItem
                      icon={Crown}
                      disabled={role !== "admin" && suspended}
                      onClick={() => setDialog("admin")}
                    >
                      {role === "admin" ? "Remove admin access" : "Make admin"}
                    </MenuItem>
                  </>
                )}
                {((suspended ? perms.unsuspend : perms.suspend && !deleted) ||
                  perms.delete) && <MenuSeparator />}
                {suspended
                  ? perms.unsuspend && (
                      <MenuItem icon={ShieldCheck} onClick={unsuspend}>
                        Reactivate user
                      </MenuItem>
                    )
                  : perms.suspend &&
                    !deleted && (
                      <MenuItem
                        icon={Ban}
                        danger
                        onClick={() => setDialog("suspend")}
                      >
                        Suspend user
                      </MenuItem>
                    )}
                {perms.delete && (
                  <MenuItem
                    icon={Trash2}
                    danger
                    onClick={() => setDialog("delete")}
                  >
                    Delete user
                  </MenuItem>
                )}
              </DropdownMenu>
            )}
          </div>
        }
      />

      {perms.self && (
        <Notice tone="info" title="This is your account">
          Change your own password and two-factor settings from{" "}
          <Link
            to="/profile"
            className="font-medium text-primary hover:underline"
          >
            Profile
          </Link>
          .
        </Notice>
      )}
      {suspended && (
        <Notice tone="danger" title="This account is suspended">
          Every request from their sessions is refused, and they can't sign in
          or place orders.
        </Notice>
      )}
      {deleted && (
        <Notice tone="warning" title="This account was deleted">
          Deleted on {fullDate(user.deleted_at!)}. Their wallet and history are
          kept.
          {perms.restore && " Restore it to let them sign in again."}
        </Notice>
      )}

      {desktopActions.length > 0 && (
        <div
          role="toolbar"
          aria-label="User actions"
          className="hidden flex-wrap items-center gap-2 lg:flex"
        >
          {desktopActions.map((a) => (
            <Button
              key={a.key}
              size="sm"
              variant={a.tone === "primary" ? "default" : "outline"}
              disabled={a.disabled}
              title={
                a.disabledReason && a.disabled ? a.disabledReason : undefined
              }
              onClick={a.onClick}
              className={cn(
                a.tone === "danger" &&
                  "border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
              )}
            >
              <a.icon /> {a.label}
            </Button>
          ))}
        </div>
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
                {user.details.stats.orders_count}
              </span>
            ),
          },
          { to: `/users/${user.id}/deposits`, label: "Deposits" },
          ...(perms.auditTrail
            ? [{ to: `/users/${user.id}/audit`, label: "Audit trail" }]
            : []),
        ]}
      />

      <Outlet context={ctx} />

      {perms.edit && (
        <EditUserDialog
          open={dialog === "edit"}
          onOpenChange={close}
          user={user}
          onSaved={reload}
        />
      )}
      {perms.changeTier && (
        <TierDialog
          open={dialog === "tier"}
          onOpenChange={close}
          user={user}
          onSaved={reload}
        />
      )}
      <ReasonDialog
        open={dialog === "suspend"}
        onOpenChange={close}
        title={`Suspend ${name}?`}
        description="Every request from their sessions is refused and they can't sign in until reactivated."
        confirmLabel="Suspend user"
        tone="warning"
        optional
        onSubmit={async (reason) => {
          try {
            await suspendUser(user.id, reason.trim() || null)
            toast.success("User suspended")
            reload()
          } catch (err) {
            toast.error("Couldn't suspend", errorMessage(err))
            throw err
          }
        }}
      />
      <ReasonDialog
        open={dialog === "delete"}
        onOpenChange={close}
        title={`Delete ${name}?`}
        description={
          <>
            They are signed out everywhere, their API tokens stop working and
            they can no longer sign in. Their wallet
            {Number(user.wallet_balance?.amount ?? 0) !== 0 &&
              ` (${usd(Number(user.wallet_balance?.amount))})`}{" "}
            and history are kept, and you can restore the account later.
          </>
        }
        confirmLabel="Delete user"
        tone="danger"
        optional
        onSubmit={async (reason) => {
          try {
            await deleteUser(user.id, reason.trim() || null)
            toast.success("User deleted")
            reload()
          } catch (err) {
            toast.error("Couldn't delete", errorMessage(err))
            throw err
          }
        }}
      />
      {perms.manageAccess && (
        <PasswordDialog
          open={dialog === "password"}
          onOpenChange={close}
          user={user}
          onSaved={reload}
        />
      )}
      {perms.manageAdmin && (
        <AdminAccessDialog
          open={dialog === "admin"}
          onOpenChange={close}
          user={user}
          onSaved={(stillAdmin) => {
            reload()
            if (!stillAdmin && user.roles.is_admin)
              navigate(`/users/${user.id}`)
          }}
        />
      )}
      {perms.adjustWallet && (
        <AdjustWalletDialog
          open={dialog === "adjust"}
          onOpenChange={close}
          user={user}
          onSaved={reload}
        />
      )}
    </div>
  )
}

/* -------------------------------- Overview -------------------------------- */

export function UserOverviewPage() {
  const { user, reload } = useUser()
  const [showIp, setShowIp] = React.useState(false)
  const { stats, referrer, referrals, access } = user.details
  const role = roleOf(user)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <SectionCard title="Profile">
          <DetailList
            items={[
              ["Full name", user.full_name || "Not set"],
              [
                "Username",
                <span
                  key="u"
                  className="inline-flex flex-wrap items-center gap-2"
                >
                  @{user.username}
                  <Badge
                    tone={user.can_change_username ? "neutral" : "warning"}
                  >
                    {user.can_change_username
                      ? "Can change it once"
                      : "Change used"}
                  </Badge>
                </span>,
              ],
              [
                "Email",
                <span
                  key="e"
                  className="inline-flex flex-wrap items-center gap-2"
                >
                  {user.email}
                  <Badge tone={user.email_verified ? "success" : "warning"}>
                    {user.email_verified
                      ? `Verified${user.email_verified_at ? ` ${fullDate(user.email_verified_at)}` : ""}`
                      : "Not verified"}
                  </Badge>
                </span>,
              ],
              ["Phone", user.phone ?? "Not provided"],
              ["Role", ROLE_LABEL[role]],
              ["Tier", TIER_LABEL[user.tier]],
              ["Joined", fullDateTime(user.created_at)],
              [
                "Last updated",
                user.updated_at ? fullDateTime(user.updated_at) : "—",
              ],
              [
                "Imported from",
                user.legacy_source ? (
                  <span
                    key="l"
                    className="inline-flex flex-wrap items-center gap-2"
                  >
                    <Badge tone="info">{user.legacy_source}</Badge>
                    {user.legacy_id && <Mono>{user.legacy_id}</Mono>}
                  </span>
                ) : (
                  "Signed up here"
                ),
              ],
              [
                "User ID",
                <Mono key="id" copy>
                  {user.uuid}
                </Mono>,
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
                  {user.two_factor_enabled
                    ? `On${user.two_factor_confirmed_at ? ` since ${fullDate(user.two_factor_confirmed_at)}` : ""}`
                    : "Off"}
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
              ["Signed-in sessions", access.app_sessions],
              ["Developer API tokens", access.developer_tokens],
              ["Telegram", access.telegram_linked ? "Linked" : "Not linked"],
              [
                "Daily spend limit",
                user.daily_limit_usd === null
                  ? "Uses the global limit"
                  : usd(Number(user.daily_limit_usd.amount)),
              ],
            ]}
          />
        </SectionCard>
        <DeveloperTokensCard
          userId={user.id}
          name={displayName(user)}
          onChange={reload}
        />
      </div>

      <div className="space-y-4">
        <SectionCard title="Wallet">
          <p className="font-heading text-3xl font-semibold tabular-nums">
            {usd(Number(user.wallet_balance?.amount ?? 0))}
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
              ["Orders", stats.orders_count],
              ["Total spent", usd(Number(stats.spent.amount))],
              [
                "Last order",
                stats.last_order_at ? fullDate(stats.last_order_at) : "—",
              ],
            ]}
          />
        </SectionCard>
        <SectionCard title="Referrals">
          <DetailList
            items={[
              [
                "Referred by",
                referrer ? (
                  <Link
                    key="r"
                    to={`/users/${referrer.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {referrer.full_name || `@${referrer.username}`}
                    {referrer.deleted && " (deleted)"}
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
              ["People referred", referrals.referees_count],
              ["Rewards paid", usd(Number(referrals.rewards_paid.amount))],
              ["Rewards on hold", usd(Number(referrals.rewards_held.amount))],
            ]}
          />
        </SectionCard>
      </div>
    </div>
  )
}

/* --------------------------------- Dialogs -------------------------------- */

/** Resets a dialog's form each time it opens. */
function useOpenSession(open: boolean) {
  const [session, setSession] = React.useState(0)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession((s) => s + 1)
  }
  return session
}

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUserDetail
  onSaved: () => void
}

function EditUserDialog({ open, onOpenChange, user, onSaved }: DialogProps) {
  const session = useOpenSession(open)
  const [busy, setBusy] = React.useState(false)
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Edit user"
      description="Tier, status, password and admin access have their own actions."
      icon={Pencil}
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="edit-user-form" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Save changes
          </Button>
        </>
      }
    >
      <EditUserForm
        key={session}
        user={user}
        setBusy={setBusy}
        onSaved={() => {
          onSaved()
          onOpenChange(false)
        }}
      />
    </Modal>
  )
}

type EditField =
  | "full_name"
  | "username"
  | "email"
  | "phone"
  | "daily_limit_usd"
  | "referral_code"
  | "referred_by"

function EditUserForm({
  user,
  setBusy,
  onSaved,
}: {
  user: AdminUserDetail
  setBusy: (busy: boolean) => void
  onSaved: () => void
}) {
  const toast = useToast()
  const role = roleOf(user)
  const [name, setName] = React.useState(user.full_name)
  const [username, setUsername] = React.useState(user.username)
  const [email, setEmail] = React.useState(user.email)
  const [verified, setVerified] = React.useState(user.email_verified)
  const [phone, setPhone] = React.useState(user.phone ?? "")
  const [limit, setLimit] = React.useState(user.daily_limit_usd?.amount ?? "")
  const [code, setCode] = React.useState(user.referral_code)
  const initialReferrer = user.details.referrer?.username ?? ""
  const [referrer, setReferrer] = React.useState(initialReferrer)
  const [canChangeUsername, setCanChangeUsername] = React.useState(
    user.can_change_username
  )
  const [assistant, setAssistant] = React.useState(user.roles.is_assistant)
  const [errors, setErrors] = React.useState<
    Partial<Record<EditField, string>>
  >({})

  const emailChanged = email.trim().toLowerCase() !== user.email

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: Partial<Record<EditField, string>> = {}
    if (name.trim().length < 2) found.full_name = "At least 2 characters."
    if (!/^[a-z0-9_]{3,30}$/i.test(username.trim()))
      found.username = "3-30 letters, numbers or underscores."
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      found.email = "Enter a valid email."
    if (phone && !/^\+?[0-9\s\-().]{7,20}$/.test(phone))
      found.phone = "7-15 digits, optional leading +."
    if (limit && !/^\d+(\.\d{1,2})?$/.test(limit.trim()))
      found.daily_limit_usd = "An amount in USD (up to 2 decimals), or empty."
    if (!/^[A-Za-z0-9]{4,16}$/.test(code.trim()))
      found.referral_code = "4-16 letters and numbers."
    setErrors(found)
    if (Object.keys(found).length) return

    const patch: UserPatch = {}
    if (name.trim() !== user.full_name) patch.full_name = name.trim()
    if (username.trim().toLowerCase() !== user.username)
      patch.username = username.trim()
    if (emailChanged) patch.email = email.trim()
    if (verified !== user.email_verified || (emailChanged && verified))
      patch.email_verified = verified
    if ((phone.trim() || null) !== user.phone)
      patch.phone = phone.trim() || null
    if ((limit.trim() || null) !== (user.daily_limit_usd?.amount ?? null)) {
      patch.daily_limit_usd = limit.trim() || null
    }
    if (code.trim().toUpperCase() !== user.referral_code)
      patch.referral_code = code.trim()
    if (canChangeUsername !== user.can_change_username)
      patch.can_change_username = canChangeUsername
    if (role !== "admin" && assistant !== user.roles.is_assistant)
      patch.is_assistant = assistant

    setBusy(true)
    try {
      if (referrer.trim().replace(/^@/, "") !== initialReferrer) {
        const wanted = referrer.trim().replace(/^@/, "").toLowerCase()
        if (wanted === "") {
          patch.referred_by = null
        } else {
          const match = (
            await listUsers({ q: wanted, trashed: "with", per_page: 50 })
          ).data.find((u) => u.username === wanted)
          if (!match) {
            setErrors({ referred_by: "No user has that username." })
            return
          }
          patch.referred_by = match.id
        }
      }

      if (Object.keys(patch).length === 0) {
        onSaved()
        return
      }

      await updateUser(user.id, patch)
      toast.success("User updated", `${name.trim()} was saved.`)
      onSaved()
    } catch (err) {
      const fields = fieldErrors<EditField>(err, {
        full_name: "full_name",
        username: "username",
        email: "email",
        phone: "phone",
        daily_limit_usd: "daily_limit_usd",
        referral_code: "referral_code",
        referred_by: "referred_by",
      })
      if (fields) setErrors(fields)
      else toast.error("Couldn't save", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      id="edit-user-form"
      noValidate
      className="space-y-4 pb-2"
      onSubmit={submit}
    >
      <Field label="Full name" error={errors.full_name}>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(errors.full_name)}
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
      <Field
        label="Email"
        error={errors.email}
        hint={
          emailChanged
            ? "A new email is marked unverified unless you switch Verified on below."
            : undefined
        }
      >
        <Input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (e.target.value.trim().toLowerCase() !== user.email)
              setVerified(false)
          }}
          aria-invalid={Boolean(errors.email)}
        />
      </Field>
      <ToggleRow
        label="Email verified"
        description="Mark the email as confirmed without sending a code."
        checked={verified}
        onChange={setVerified}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Daily spend limit (USD)"
          error={errors.daily_limit_usd}
          hint="Empty uses the global limit."
        >
          <Input
            inputMode="decimal"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            aria-invalid={Boolean(errors.daily_limit_usd)}
          />
        </Field>
        <Field label="Referral code" error={errors.referral_code}>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-invalid={Boolean(errors.referral_code)}
          />
        </Field>
      </div>
      <Field
        label="Referred by"
        error={errors.referred_by}
        hint="Their username, or empty for nobody. Only rewards from now on change."
      >
        <Input
          value={referrer}
          onChange={(e) => setReferrer(e.target.value)}
          placeholder="username"
          aria-invalid={Boolean(errors.referred_by)}
        />
      </Field>
      <ToggleRow
        label="Allow a username change"
        description="Lets them change their own username once more from their profile."
        checked={canChangeUsername}
        onChange={setCanChangeUsername}
      />
      {role !== "admin" && (
        <ToggleRow
          label="Assistant access"
          description="Lets them work on orders, deposits, users and support. They are signed out and must set up 2FA before the console opens for them."
          checked={assistant}
          onChange={setAssistant}
        />
      )}
    </form>
  )
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <Switch label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

function TierDialog({ open, onOpenChange, user, onSaved }: DialogProps) {
  const toast = useToast()
  const [tier, setTier] = React.useState<UserTier>(user.tier)
  const [busy, setBusy] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTier(user.tier)
  }

  const save = async () => {
    setBusy(true)
    try {
      await changeTier(user.id, tier)
      toast.success(
        "Tier changed",
        `${displayName(user)} is now ${TIER_LABEL[tier]}.`
      )
      onSaved()
      onOpenChange(false)
    } catch (err) {
      toast.error("Couldn't change the tier", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Change tier"
      description="Tier decides which markup applies to their purchases. No charge is made."
      icon={Layers}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button disabled={busy || tier === user.tier} onClick={save}>
            {busy && <Loader2 className="animate-spin" />}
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

function PasswordDialog({ open, onOpenChange, user, onSaved }: DialogProps) {
  const toast = useToast()
  const session = useOpenSession(open)
  const [password, setPasswordValue] = React.useState("")
  const [show, setShow] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)
  const [lastSession, setLastSession] = React.useState(session)
  if (session !== lastSession) {
    setLastSession(session)
    setPasswordValue("")
    setShow(false)
    setError(undefined)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) {
      setError("At least 8 characters.")
      return
    }
    setBusy(true)
    try {
      await setPassword(user.id, password)
      toast.success(
        "Password set",
        `${displayName(user)} was signed out everywhere.`
      )
      onSaved()
      onOpenChange(false)
    } catch (err) {
      const fields = fieldErrors<"password">(err, { password: "password" })
      if (fields?.password) setError(fields.password)
      else toast.error("Couldn't set the password", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Set a new password"
      description={`${displayName(user)} is signed out everywhere and signs in with this password. Share it with them privately.`}
      icon={KeyRound}
      tone="warning"
      size="sm"
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="set-password-form" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Set password
          </Button>
        </>
      }
    >
      <form
        id="set-password-form"
        noValidate
        className="pb-2"
        onSubmit={submit}
      >
        <Field label="New password" error={error} hint="At least 8 characters.">
          <div className="relative">
            <Input
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => {
                setPasswordValue(e.target.value)
                setError(undefined)
              }}
              autoComplete="new-password"
              aria-invalid={Boolean(error)}
              className="pr-10"
              autoFocus
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow((s) => !s)}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {show ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </Field>
      </form>
    </Modal>
  )
}

function AdminAccessDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: Omit<DialogProps, "onSaved"> & { onSaved: (isAdmin: boolean) => void }) {
  const toast = useToast()
  const session = useOpenSession(open)
  const [password, setPasswordValue] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)
  const [lastSession, setLastSession] = React.useState(session)
  if (session !== lastSession) {
    setLastSession(session)
    setPasswordValue("")
    setError(undefined)
  }
  const revoking = user.roles.is_admin

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) {
      setError("Enter your password.")
      return
    }
    setBusy(true)
    try {
      if (revoking) await revokeAdmin(user.id, password)
      else await grantAdmin(user.id, password)
      toast.success(revoking ? "Admin access removed" : "Admin access granted")
      onSaved(!revoking)
      onOpenChange(false)
    } catch (err) {
      const fields = fieldErrors<"current_password">(err, {
        current_password: "current_password",
      })
      if (fields?.current_password) setError(fields.current_password)
      else toast.error("That didn't work", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={
        revoking
          ? `Remove ${displayName(user)}'s admin access?`
          : `Make ${displayName(user)} an admin?`
      }
      description={
        revoking
          ? "They keep their account but lose the admin console. They are signed out everywhere."
          : "Admins can change every setting, price and user, and move money. They are signed out everywhere and must set up 2FA before the console opens for them."
      }
      icon={Crown}
      tone={revoking ? "warning" : "danger"}
      size="sm"
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="admin-access-form" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {revoking ? "Remove admin access" : "Make admin"}
          </Button>
        </>
      }
    >
      <form
        id="admin-access-form"
        noValidate
        className="pb-2"
        onSubmit={submit}
      >
        <Field
          label="Your password"
          error={error}
          hint="Confirms it's you making this change."
        >
          <Input
            type="password"
            value={password}
            onChange={(e) => {
              setPasswordValue(e.target.value)
              setError(undefined)
            }}
            autoComplete="current-password"
            aria-invalid={Boolean(error)}
            autoFocus
          />
        </Field>
      </form>
    </Modal>
  )
}

function AdjustWalletDialog({
  open,
  onOpenChange,
  user,
  onSaved,
}: DialogProps) {
  const toast = useToast()
  const [amount, setAmount] = React.useState("")
  const [error, setError] = React.useState<string>()
  // One key per opening, so a double submit or a retry never posts twice.
  const [key, setKey] = React.useState("")
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setAmount("")
      setError(undefined)
      setKey(crypto.randomUUID())
    }
  }
  const balance = Number(user.wallet_balance?.amount ?? 0)

  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adjust wallet"
      description={`Credit or debit ${displayName(user)}'s wallet. Current balance ${usd(balance)}. Recorded in the ledger and audit log.`}
      confirmLabel="Apply adjustment"
      tone="warning"
      onSubmit={async (reason) => {
        const value = amount.trim()
        if (!/^-?\d+(\.\d{1,4})?$/.test(value) || Number(value) === 0) {
          setError(
            "Enter a non-zero amount (up to 4 decimals). Use a minus sign to debit."
          )
          throw new Error("invalid amount")
        }
        try {
          await adjustWallet(user.id, value, reason, key)
          toast.success(
            `${Number(value) > 0 ? "Credited" : "Debited"} ${usd(Math.abs(Number(value)))}`
          )
          onSaved()
        } catch (err) {
          const fields = fieldErrors<"amount">(err, { amount: "amount" })
          if (fields?.amount) setError(fields.amount)
          else toast.error("Couldn't adjust the wallet", errorMessage(err))
          throw err
        }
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
