import * as React from "react"
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom"
import { Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { NOT_STAFF, useAuth } from "@/auth/auth"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import { usePageTitle } from "@/lib/hooks"

export function TwoFactorPage() {
  usePageTitle("Two-factor check")
  const { challenge, verifyTwoFactor, cancelSignIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const from = (location.state as { from?: string } | null)?.from ?? "/"

  const [recovery, setRecovery] = React.useState(false)
  const [code, setCode] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)

  // Opened directly (or after a reload, or the ticket ran out) with no password step behind it.
  if (!challenge) return <Navigate to="/login" replace state={{ from }} />

  const verify = async (value: string) => {
    const clean = value.trim()
    if (recovery ? clean.length < 6 : !/^\d{6}$/.test(clean)) {
      setError(
        recovery
          ? "Enter one of your recovery codes."
          : "Enter the 6-digit code from your authenticator app."
      )
      return
    }
    setError(undefined)
    setBusy(true)
    try {
      await verifyTwoFactor(clean)
      toast.success("Signed in")
      navigate(from, { replace: true })
    } catch (err) {
      setBusy(false)
      if (err instanceof ApiError && err.code === "LOGIN_TICKET_INVALID") {
        navigate("/login", { replace: true, state: { from, notice: err.message } })
      } else if (err instanceof ApiError && err.code === NOT_STAFF) {
        navigate("/login", {
          replace: true,
          state: { notice: "This account doesn't have admin access. Use the customer app instead." },
        })
      } else {
        setError(errorMessage(err))
        setCode("")
      }
    }
  }

  return (
    <div>
      <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
        <ShieldCheck className="size-5" />
      </span>
      <h1 className="font-heading text-2xl font-semibold">Two-factor check</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {recovery
          ? `Enter a recovery code for ${challenge.identifier}. Each code works once.`
          : `Enter the 6-digit code from your authenticator app for ${challenge.identifier}.`}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void verify(code)
        }}
        noValidate
        className="mt-6 space-y-4"
      >
        <Field label={recovery ? "Recovery code" : "Authentication code"} error={error}>
          {recovery ? (
            <Input
              key="recovery"
              autoComplete="off"
              autoFocus
              maxLength={32}
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setError(undefined)
              }}
              aria-invalid={Boolean(error)}
              className="font-mono"
            />
          ) : (
            <Input
              key="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => {
                const next = e.target.value.replace(/\D/g, "")
                setCode(next)
                setError(undefined)
                if (next.length === 6 && !busy) void verify(next)
              }}
              aria-invalid={Boolean(error)}
              className="text-center font-mono text-lg tracking-[0.4em]"
            />
          )}
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Verify and sign in
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          setRecovery((r) => !r)
          setCode("")
          setError(undefined)
        }}
        className="mt-4 w-full text-center text-[13px] font-medium text-primary hover:underline"
      >
        {recovery ? "Use the authenticator app instead" : "Lost your phone? Use a recovery code"}
      </button>

      {!recovery && (
        <Notice className="mt-4">
          No access to the app or your recovery codes? Ask another admin to reset your 2FA.
        </Notice>
      )}

      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        <Link
          to="/login"
          onClick={cancelSignIn}
          className="font-medium text-primary hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  )
}
