import * as React from "react"
import { QRCodeSVG } from "qrcode.react"
import { Copy, Download, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Mono, Notice } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage, fieldErrors } from "@/lib/api/client"
import { authApi, type TwoFactorSetup } from "@/lib/api/auth"

/** The recovery codes, shown once, with copy and download. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  const toast = useToast()
  const text = codes.join("\n")
  const download = () => {
    const url = URL.createObjectURL(new Blob([text + "\n"], { type: "text/plain" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "goflexa-admin-recovery-codes.txt"
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="space-y-3">
      <Notice tone="warning" title="Save these recovery codes now">
        Each code signs you in once if you lose your phone. They won't be shown again.
      </Notice>
      <div className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/40 p-3 font-mono text-sm">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard?.writeText(text)
            toast.success("Recovery codes copied")
          }}
        >
          <Copy /> Copy
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <Download /> Download
        </Button>
      </div>
    </div>
  )
}

type Step =
  | { kind: "password" }
  | { kind: "scan"; setup: TwoFactorSetup }
  | { kind: "codes"; codes: string[] }

/**
 * Turns 2FA on: confirm the password, scan the QR code, enter a code, then
 * save the recovery codes. `onDone` runs after the codes are acknowledged.
 */
export function TwoFactorSetupFlow({
  onDone,
  onCancel,
}: {
  onDone: () => void | Promise<void>
  onCancel?: () => void
}) {
  const [step, setStep] = React.useState<Step>({ kind: "password" })
  const [password, setPassword] = React.useState("")
  const [code, setCode] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)

  const start = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) return setError("Enter your password.")
    setBusy(true)
    try {
      setStep({ kind: "scan", setup: await authApi.setupTwoFactor(password) })
      setPassword("")
      setError(undefined)
    } catch (err) {
      setError(fieldErrors(err, { password: "password" })?.password ?? errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from the app.")
    setBusy(true)
    try {
      const res = await authApi.confirmTwoFactor(code)
      setStep({ kind: "codes", codes: res.recovery_codes })
      setError(undefined)
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "VALIDATION_FAILED"
          ? (fieldErrors(err, { code: "code" })?.code ?? errorMessage(err))
          : errorMessage(err)
      )
    } finally {
      setBusy(false)
    }
  }

  if (step.kind === "password") {
    return (
      <form onSubmit={start} noValidate className="space-y-4">
        <Field label="Your password" error={error}>
          <Input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(undefined)
            }}
            aria-invalid={Boolean(error)}
          />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Continue
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    )
  }

  if (step.kind === "scan") {
    return (
      <form onSubmit={confirm} noValidate className="flex flex-wrap items-start gap-6">
        <div className="rounded-xl border bg-white p-3">
          <QRCodeSVG value={step.setup.otpauth_url} size={152} />
        </div>
        <div className="min-w-60 flex-1 space-y-3">
          <p className="text-sm text-muted-foreground">
            Scan the code with your authenticator app (Google Authenticator, 1Password, Authy…), or enter this key by hand:
          </p>
          <Mono copy>{step.setup.secret}</Mono>
          <Field label="6-digit code from the app" error={error}>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, ""))
                setError(undefined)
              }}
              aria-invalid={Boolean(error)}
              className="max-w-40 font-mono tracking-[0.3em]"
            />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              Verify and turn on
            </Button>
            {onCancel && (
              <Button type="button" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-4">
      <RecoveryCodes codes={step.codes} />
      <Button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await onDone()
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy && <Loader2 className="animate-spin" />}
        I've saved them
      </Button>
    </div>
  )
}
