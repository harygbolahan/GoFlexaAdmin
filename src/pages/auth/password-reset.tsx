import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { wait } from "@/data/common"
import { usePageTitle } from "@/lib/hooks"

/** Step 1: ask for a reset code by email. */
export function ForgotPasswordPage() {
  usePageTitle("Forgot password")
  const navigate = useNavigate()
  const [email, setEmail] = React.useState("")
  const [error, setError] = React.useState<string>()
  const [busy, setBusy] = React.useState(false)
  const [sent, setSent] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email))
      return setError("Enter a valid email address.")
    setError(undefined)
    setBusy(true)
    await wait(800)
    setBusy(false)
    setSent(true)
  }

  if (sent) {
    return (
      <div>
        <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-success/14 text-success">
          <MailCheck className="size-5" />
        </span>
        <h1 className="font-heading text-2xl font-semibold">
          Check your email
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          If {email} belongs to a staff account, a 6-digit reset code is on its
          way. It expires in 15 minutes.
        </p>
        <Button
          size="lg"
          className="mt-6 w-full"
          onClick={() => navigate("/reset-password", { state: { email } })}
        >
          Enter the code
        </Button>
        <BackToSignIn />
      </div>
    )
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Forgot password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter your staff email and we will send a reset code.
      </p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Field label="Email" error={error}>
          <Input
            type="email"
            autoComplete="username"
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(error)}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Send reset code
        </Button>
      </form>
      <BackToSignIn />
    </div>
  )
}

/** Step 2: the code and a new password. */
export function ResetPasswordPage() {
  usePageTitle("Reset password")
  const navigate = useNavigate()
  const toast = useToast()
  const [code, setCode] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!/^\d{6}$/.test(code))
      found.code = "Enter the 6-digit code from the email."
    if (password.length < 10) found.password = "Use at least 10 characters."
    if (confirm !== password) found.confirm = "The passwords do not match."
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    await wait(900)
    toast.success("Password updated", "Sign in with your new password.")
    navigate("/login", { replace: true })
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Reset password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the code we emailed you and choose a new password.
      </p>
      <Notice className="mt-6" title="Demo mode">
        Any six digits work as the code.
      </Notice>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Field label="Reset code" error={errors.code}>
          <Input
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            aria-invalid={Boolean(errors.code)}
            className="font-mono tracking-[0.3em]"
          />
        </Field>
        <Field
          label="New password"
          error={errors.password}
          hint="At least 10 characters, and not found in a known breach."
        >
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(errors.password)}
          />
        </Field>
        <Field label="Confirm new password" error={errors.confirm}>
          <Input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={Boolean(errors.confirm)}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Update password
        </Button>
      </form>
      <BackToSignIn />
    </div>
  )
}

function BackToSignIn() {
  return (
    <p className="mt-6 text-center text-[13px]">
      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-3.5" />
        Back to sign in
      </Link>
    </p>
  )
}
