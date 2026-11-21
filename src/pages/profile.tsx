import * as React from "react"
import {
  Loader2,
  QrCode,
  Save,
  Send,
  ShieldCheck,
  ShieldOff,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Checkbox, Field, Input } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { Avatar, Mono, PageHeader, SectionCard } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/auth/auth"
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

export function ProfilePage() {
  usePageTitle("My profile")
  const { user } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const run = useMockAction()

  const [name, setName] = React.useState(user?.name ?? "")
  const [email, setEmail] = React.useState(user?.email ?? "")
  const [phone, setPhone] = React.useState("+2348030000001")
  const [profileError, setProfileError] = React.useState<
    Record<string, string>
  >({})

  const [pw, setPw] = React.useState({ current: "", next: "", confirm: "" })
  const [pwError, setPwError] = React.useState<Record<string, string>>({})
  const [pwBusy, setPwBusy] = React.useState(false)

  const [twoFactor, setTwoFactor] = React.useState(true)
  const [showSetup, setShowSetup] = React.useState(false)
  const [code, setCode] = React.useState("")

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
    if (pw.next.length < 10) found.next = "Use at least 10 characters."
    if (pw.confirm !== pw.next) found.confirm = "The passwords do not match."
    setPwError(found)
    if (Object.keys(found).length) return
    setPwBusy(true)
    await run({
      loading: "Updating password…",
      success: "Password updated. Other devices were signed out.",
    })
    setPw({ current: "", next: "", confirm: "" })
    setPwBusy(false)
  }

  const disableTwoFactor = async () => {
    const ok = await confirm({
      title: "Turn off two-factor authentication?",
      description: "Your account will only be protected by your password.",
      confirmLabel: "Turn off 2FA",
      tone: "danger",
    })
    if (!ok) return
    await run({ loading: "Turning off 2FA…", success: "2FA turned off" })
    setTwoFactor(false)
  }

  const confirmSetup = async () => {
    if (!/^\d{6}$/.test(code))
      return toast.error(
        "Enter the 6-digit code",
        "Any six digits work in this demo."
      )
    await run({
      loading: "Verifying…",
      success: "Two-factor authentication is on",
    })
    setTwoFactor(true)
    setShowSetup(false)
    setCode("")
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
          description="Changing it signs you out of other devices."
        >
          <form onSubmit={changePassword} noValidate className="space-y-4">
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
              hint="At least 10 characters, and not found in a known breach."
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
            <Button type="submit" disabled={pwBusy}>
              {pwBusy && <Loader2 className="animate-spin" />}
              Update password
            </Button>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title="Two-factor authentication"
        description="Staff sign-in asks for a code from your authenticator app."
        action={
          <Badge tone={twoFactor ? "success" : "warning"}>
            {twoFactor ? "On" : "Off"}
          </Badge>
        }
      >
        {twoFactor ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-success" />
              Your account asks for a code at every sign-in.
            </p>
            <Button variant="outline" onClick={disableTwoFactor}>
              <ShieldOff /> Turn off 2FA
            </Button>
          </div>
        ) : showSetup ? (
          <div className="flex flex-wrap items-start gap-6">
            <div className="flex size-32 items-center justify-center rounded-xl border bg-white text-black">
              <QrCode className="size-24" />
            </div>
            <div className="min-w-60 flex-1 space-y-3">
              <p className="text-sm text-muted-foreground">
                Scan the code with your authenticator app, or enter this key by
                hand:
              </p>
              <Mono copy>JBSWY3DPEHPK3PXP</Mono>
              <Field label="6-digit code from the app">
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  className="max-w-40 font-mono tracking-[0.3em]"
                />
              </Field>
              <div className="flex gap-2">
                <Button onClick={confirmSetup}>Verify and turn on</Button>
                <Button variant="ghost" onClick={() => setShowSetup(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <Button onClick={() => setShowSetup(true)}>
            <ShieldCheck /> Set up 2FA
          </Button>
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
