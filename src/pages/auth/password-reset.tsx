import * as React from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { authApi } from "@/lib/api/auth"
import { errorMessage, fieldErrors } from "@/lib/api/client"
import { usePageTitle } from "@/lib/hooks"

/** Matches the backend's PasswordPolicy (8–128, plus the breached check when the admin turns it on). */
const MIN_PASSWORD = 8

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
    try {
      await authApi.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      setError(fieldErrors(err, { email: "email" })?.email ?? errorMessage(err))
    } finally {
      setBusy(false)
    }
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
          If {email} belongs to an account, a 6-digit reset code is on its way.
        </p>
        <Button
          size="lg"
          className="mt-6 w-full"
          onClick={() =>
            navigate("/reset-password", { state: { email: email.trim() } })
          }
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

type ResetField = "email" | "code" | "password" | "confirm"

/** Step 2: the code and a new password. */
export function ResetPasswordPage() {
  usePageTitle("Reset password")
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const passedEmail = (location.state as { email?: string } | null)?.email ?? ""
  const [email, setEmail] = React.useState(passedEmail)
  const [code, setCode] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [errors, setErrors] = React.useState<Partial<Record<ResetField | "form", string>>>({})
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) found.email = "Enter a valid email address."
    if (!/^\d{6}$/.test(code))
      found.code = "Enter the 6-digit code from the email."
    if (password.length < MIN_PASSWORD) found.password = `Use at least ${MIN_PASSWORD} characters.`
    if (confirm !== password) found.confirm = "The passwords do not match."
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      await authApi.resetPassword(email.trim(), code, password, confirm)
      toast.success("Password updated", "Sign in with your new password.")
      navigate("/login", { replace: true })
    } catch (err) {
      const fields = fieldErrors<ResetField>(err, {
        email: "email",
        code: "code",
        password: "password",
        password_confirmation: "confirm",
      })
      setErrors(fields ?? { form: errorMessage(err) })
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Reset password</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the code we emailed you and choose a new password.
      </p>
      {errors.form && (
        <Notice className="mt-6" tone="danger">
          {errors.form}
        </Notice>
      )}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {!passedEmail && (
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
            />
          </Field>
        )}
        <Field label="Reset code" error={errors.code}>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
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
          hint={`At least ${MIN_PASSWORD} characters.`}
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
