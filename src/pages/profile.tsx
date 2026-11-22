import * as React from "react"
import { useNavigate } from "react-router-dom"
import {
  KeyRound,
  Loader2,
  LogOut,
  Save,
  Send,
  ShieldCheck,
  ShieldOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Checkbox, Field, Input } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { Avatar, Notice, PageHeader, SectionCard } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
import { RecoveryCodes, TwoFactorSetupFlow } from "@/components/auth/two-factor-setup"
import { authApi } from "@/lib/api/auth"
import { errorMessage, fieldErrors } from "@/lib/api/client"
import { humanize } from "@/data/common"
import { useMockAction, usePageTitle } from "@/lib/hooks"

const EVENTS = [
  "deposit_credited",
  "order_completed",
  "order_failed",
  "order_refunded",
  "ticket_reply",
  "new_login",
  "supplier_balance_low",
  "order_needs_review",
] as const
const CHANNELS = [
  { key: "database", label: "In-app" },
  { key: "mail", label: "Email" },
  { key: "telegram", label: "Telegram" },
] as const

type Prefs = Record<string, Record<string, boolean>>

const defaultPrefs = (): Prefs =>
  Object.fromEntries(
    EVENTS.map((e) => [
      e,
      {
        database: true,
        mail: e !== "ticket_reply",
        telegram: e === "supplier_balance_low" || e === "order_needs_review",
      },
    ])
  )

/** Matches the backend's PasswordPolicy. */
const MIN_PASSWORD = 8

type TwoFactorMode =
  | { kind: "idle" }
  | { kind: "setup" }
  | { kind: "disable" }
  | { kind: "regenerate" }
  | { kind: "codes"; codes: string[] }

export function ProfilePage() {
  usePageTitle("My profile")
  const { user, refresh, signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()

  const [name, setName] = React.useState(user?.name ?? "")
  const [email, setEmail] = React.useState(user?.email ?? "")
  const [phone, setPhone] = React.useState("")
  const [profileError, setProfileError] = React.useState<
    Record<string, string>
  >({})

  const [pw, setPw] = React.useState({ current: "", next: "", confirm: "" })
  const [pwError, setPwError] = React.useState<Partial<Record<string, string>>>({})
  const [pwBusy, setPwBusy] = React.useState(false)

  const [tfa, setTfa] = React.useState<TwoFactorMode>({ kind: "idle" })
  const [tfaPassword, setTfaPassword] = React.useState("")
  const [tfaCode, setTfaCode] = React.useState("")
  const [tfaError, setTfaError] = React.useState<Partial<Record<string, string>>>({})
  const [tfaBusy, setTfaBusy] = React.useState(false)

  const [prefs, setPrefs] = React.useState<Prefs>(defaultPrefs)
  const [telegramLinked, setTelegramLinked] = React.useState(false)

  if (!user) return null

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (name.trim().length < 2) found.name = "At least 2 characters."
    if (!/^\S+@\S+\.\S+$/.test(email)) found.email = "Enter a valid email."
    if (phone && !/^\+?[0-9]{7,15}$/.test(phone))
      found.phone = "7-15 digits, optional leading +."
    setProfileError(found)
    if (Object.keys(found).length) return
    await run({ loading: "Saving profile…", success: "Profile saved" })
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!pw.current) found.current = "Enter your current password."
    if (pw.next.length < MIN_PASSWORD) found.next = `Use at least ${MIN_PASSWORD} characters.`
    if (pw.confirm !== pw.next) found.confirm = "The passwords do not match."
    setPwError(found)
    if (Object.keys(found).length) return
    setPwBusy(true)
    try {
      await authApi.changePassword(pw.current, pw.next, pw.confirm)
      toast.success("Password updated", "Your other devices were signed out.")
      setPw({ current: "", next: "", confirm: "" })
    } catch (err) {
      setPwError(
        fieldErrors(err, {
          current_password: "current",
          password: "next",
          password_confirmation: "confirm",
        }) ?? { form: errorMessage(err) }
      )
    } finally {
      setPwBusy(false)
    }
  }

  const signOutEverywhere = async () => {
    const ok = await confirm({
      title: "Sign out of every device?",
      description: "This also signs you out here. You'll need your password and 2FA code to sign back in.",
      confirmLabel: "Sign out everywhere",
      tone: "danger",
    })
    if (!ok) return
    await signOut({ all: true })
    navigate("/login", { replace: true, state: { notice: "You were signed out of every device." } })
  }

  const openTfa = (mode: TwoFactorMode) => {
    setTfa(mode)
    setTfaPassword("")
    setTfaCode("")
    setTfaError({})
  }

  const disableTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!tfaPassword) found.password = "Enter your password."
    if (!tfaCode.trim()) found.code = "Enter a code from the app or a recovery code."
    setTfaError(found)
    if (Object.keys(found).length) return
    setTfaBusy(true)
    try {
      await authApi.disableTwoFactor(tfaPassword, tfaCode.trim())
      toast.success("Two-factor authentication is off")
      openTfa({ kind: "idle" })
      // If staff 2FA is enforced, this sends the app to the setup screen.
      await refresh()
    } catch (err) {
      setTfaError(
        fieldErrors(err, { password: "password", code: "code" }) ?? {
          code: errorMessage(err),
        }
      )
    } finally {
      setTfaBusy(false)
    }
  }

  const regenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tfaPassword) return setTfaError({ password: "Enter your password." })
    setTfaBusy(true)
    try {
      const res = await authApi.regenerateRecoveryCodes(tfaPassword)
      openTfa({ kind: "codes", codes: res.recovery_codes })
      toast.success("New recovery codes created", "The old ones no longer work.")
    } catch (err) {
      setTfaError(
        fieldErrors(err, { password: "password" }) ?? { password: errorMessage(err) }
      )
    } finally {
      setTfaBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My profile"
        description="Your staff account, sign-in security and alerts."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Profile"
          action={
            <div className="flex items-center gap-2">
              <Avatar name={user.name} />
              <Badge tone={user.role === "admin" ? "brand" : "info"}>
                {user.role === "admin" ? "Admin" : "Assistant"}
              </Badge>
            </div>
          }
        >
          <form onSubmit={saveProfile} noValidate className="space-y-4">
            <Field label="Full name" error={profileError.name}>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(profileError.name)}
              />
            </Field>
            <Field label="Email" error={profileError.email}>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(profileError.email)}
              />
            </Field>
            <Field label="Phone" error={profileError.phone}>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={Boolean(profileError.phone)}
              />
            </Field>
            <Button type="submit">
              <Save /> Save profile
            </Button>
          </form>
        </SectionCard>

        <SectionCard
          title="Password"
          description="Changing it signs you out of your other devices."
        >
          <form onSubmit={changePassword} noValidate className="space-y-4">
            {pwError.form && <Notice tone="danger">{pwError.form}</Notice>}
            <Field label="Current password" error={pwError.current}>
              <Input
                type="password"
                autoComplete="current-password"
                value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })}
                aria-invalid={Boolean(pwError.current)}
              />
            </Field>
            <Field
              label="New password"
              error={pwError.next}
              hint={`At least ${MIN_PASSWORD} characters.`}
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={pw.next}
                onChange={(e) => setPw({ ...pw, next: e.target.value })}
                aria-invalid={Boolean(pwError.next)}
              />
            </Field>
            <Field label="Confirm new password" error={pwError.confirm}>
              <Input
                type="password"
                autoComplete="new-password"
                value={pw.confirm}
                onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                aria-invalid={Boolean(pwError.confirm)}
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="submit" disabled={pwBusy}>
                {pwBusy && <Loader2 className="animate-spin" />}
                Update password
              </Button>
              <Button type="button" variant="ghost" onClick={signOutEverywhere}>
                <LogOut /> Sign out everywhere
              </Button>
            </div>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title="Two-factor authentication"
        description="Staff sign-in asks for a code from your authenticator app."
        action={
          <Badge tone={user.twoFactorEnabled ? "success" : "warning"}>
            {user.twoFactorEnabled ? "On" : "Off"}
          </Badge>
        }
      >
        {!user.twoFactorEnabled ? (
          tfa.kind === "setup" ? (
            <TwoFactorSetupFlow
              onCancel={() => openTfa({ kind: "idle" })}
              onDone={async () => {
                await refresh()
                openTfa({ kind: "idle" })
                toast.success("Two-factor authentication is on")
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Your account is protected by your password only.
              </p>
              <Button onClick={() => openTfa({ kind: "setup" })}>
                <ShieldCheck /> Set up 2FA
              </Button>
            </div>
          )
        ) : tfa.kind === "codes" ? (
          <div className="space-y-4">
            <RecoveryCodes codes={tfa.codes} />
            <Button onClick={() => openTfa({ kind: "idle" })}>Done</Button>
          </div>
        ) : tfa.kind === "disable" ? (
          <form onSubmit={disableTwoFactor} noValidate className="max-w-md space-y-4">
            <Notice tone="warning">
              Your account will only be protected by your password. If staff 2FA
              is required, you'll be asked to set it up again straight away (use
              this to move to a new phone).
            </Notice>
            <Field label="Password" error={tfaError.password}>
              <Input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={tfaPassword}
                onChange={(e) => setTfaPassword(e.target.value)}
                aria-invalid={Boolean(tfaError.password)}
              />
            </Field>
            <Field
              label="Code from the app, or a recovery code"
              error={tfaError.code}
            >
              <Input
                autoComplete="one-time-code"
                maxLength={32}
                value={tfaCode}
                onChange={(e) => setTfaCode(e.target.value)}
                aria-invalid={Boolean(tfaError.code)}
                className="max-w-60 font-mono"
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" variant="destructive" disabled={tfaBusy}>
                {tfaBusy && <Loader2 className="animate-spin" />}
                Turn off 2FA
              </Button>
              <Button type="button" variant="ghost" onClick={() => openTfa({ kind: "idle" })}>
                Cancel
              </Button>
            </div>
          </form>
        ) : tfa.kind === "regenerate" ? (
          <form onSubmit={regenerateCodes} noValidate className="max-w-md space-y-4">
            <p className="text-sm text-muted-foreground">
              New codes replace the old ones, which stop working at once.
            </p>
            <Field label="Password" error={tfaError.password}>
              <Input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={tfaPassword}
                onChange={(e) => setTfaPassword(e.target.value)}
                aria-invalid={Boolean(tfaError.password)}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" disabled={tfaBusy}>
                {tfaBusy && <Loader2 className="animate-spin" />}
                Create new codes
              </Button>
              <Button type="button" variant="ghost" onClick={() => openTfa({ kind: "idle" })}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-success" />
              Your account asks for a code at every sign-in.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => openTfa({ kind: "regenerate" })}>
                <KeyRound /> New recovery codes
              </Button>
              <Button variant="outline" onClick={() => openTfa({ kind: "disable" })}>
                <ShieldOff /> Turn off 2FA
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Notifications"
        description="Choose where each alert reaches you."
        action={
          telegramLinked ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTelegramLinked(false)}
            >
              Unlink Telegram
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await run({
                  loading: "Creating a link code…",
                  success: "Linked. Send /start to the bot to confirm.",
                })
                setTelegramLinked(true)
              }}
            >
              <Send /> Link Telegram
            </Button>
          )
        }
      >
        <div className="-mx-1 scrollbar-thin overflow-x-auto px-1">
          <table className="w-full min-w-[460px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 text-left font-medium">
                  Event
                </th>
                {CHANNELS.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className="w-24 py-2 text-center font-medium"
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {EVENTS.map((e) => (
                <tr key={e}>
                  <th scope="row" className="py-2.5 text-left font-medium">
                    {humanize(e)}
                  </th>
                  {CHANNELS.map((c) => (
                    <td key={c.key} className="py-2.5 text-center">
                      <div className="flex justify-center">
                        <Checkbox
                          label={`${humanize(e)} by ${c.label}`}
                          checked={prefs[e][c.key]}
                          onCheckedChange={(v) =>
                            setPrefs((p) => ({
                              ...p,
                              [e]: { ...p[e], [c.key]: v },
                            }))
                          }
                        />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4">
          <Button
            onClick={() =>
              run({
                loading: "Saving preferences…",
                success: "Notification preferences saved",
              })
            }
          >
            <Save /> Save preferences
          </Button>
        </div>
      </SectionCard>
    </div>
  )
}
