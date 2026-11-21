import * as React from "react"
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom"
import { Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { useAuth } from "@/auth/auth"
import { useToast } from "@/components/ui/toast"
import { wait } from "@/data/common"
import { usePageTitle } from "@/lib/hooks"

export function TwoFactorPage() {
  usePageTitle("Two-factor check")
  const { pending, completeSignIn, cancelSignIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const from = (location.state as { from?: string } | null)?.from ?? "/"

  const [code, setCode] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)

  // Opened directly (or after a reload) with no password step behind it.
  if (!pending) return <Navigate to="/login" replace />

  const verify = async (value: string) => {
    if (!/^\d{6}$/.test(value)) {
      setError("Enter the 6-digit code from your authenticator app.")
      return
    }
    setError(undefined)
    setBusy(true)
    await wait(600)
    completeSignIn()
    toast.success(`Welcome back, ${pending.name.split(" ")[0]}`)
    navigate(from, { replace: true })
  }

  return (
    <div>
      <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
        <ShieldCheck className="size-5" />
      </span>
      <h1 className="font-heading text-2xl font-semibold">Two-factor check</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the 6-digit code for {pending.email}.
      </p>

      <Notice className="mt-6" title="Demo mode">
        Any six digits are accepted.
      </Notice>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          verify(code)
        }}
        noValidate
        className="mt-6 space-y-4"
      >
        <Field label="Authentication code" error={error}>
          <Input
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
              if (next.length === 6) verify(next)
            }}
            aria-invalid={Boolean(error)}
            className="text-center font-mono text-lg tracking-[0.4em]"
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Verify and sign in
        </Button>
      </form>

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
