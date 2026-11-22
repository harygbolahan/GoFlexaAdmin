import * as React from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { NOT_STAFF, useAuth } from "@/auth/auth"
import { ApiError, errorMessage } from "@/lib/api/client"
import { usePageTitle } from "@/lib/hooks"

interface LoginState {
  from?: string
  sessionEnded?: boolean
  notice?: string
}

export function LoginPage() {
  usePageTitle("Sign in")
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state as LoginState | null) ?? {}

  const [identifier, setIdentifier] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [show, setShow] = React.useState(false)
  const [errors, setErrors] = React.useState<{
    identifier?: string
    password?: string
    form?: string
  }>({})
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (!identifier.trim()) found.identifier = "Enter your email or username."
    if (!password) found.password = "Enter your password."
    setErrors(found)
    if (found.identifier || found.password) return
    setBusy(true)
    try {
      const result = await signIn(identifier, password)
      if (result === "two_factor") {
        navigate("/login/two-factor", { state: { from: state.from } })
      } else {
        navigate(state.from ?? "/", { replace: true })
      }
    } catch (err) {
      const message =
        err instanceof ApiError && err.code === NOT_STAFF
          ? "This account doesn't have admin access. Use the customer app instead."
          : errorMessage(err)
      setErrors({ form: message })
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Admin sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Use your staff account to continue.
      </p>

      {(state.sessionEnded || state.notice) && !errors.form && (
        <Notice className="mt-6" title={state.notice ? undefined : "Your session ended"}>
          {state.notice ?? "Sign in again to continue."}
        </Notice>
      )}
      {errors.form && (
        <Notice className="mt-6" tone="danger">
          {errors.form}
        </Notice>
      )}

      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Field label="Email or username" error={errors.identifier}>
          <Input
            autoComplete="username"
            autoFocus
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            aria-invalid={Boolean(errors.identifier)}
          />
        </Field>

        <Field label="Password" error={errors.password}>
          <div className="relative">
            <Input
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(errors.password)}
              className="pr-10"
            />
            <button
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => setShow((s) => !s)}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            >
              {show ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </Field>

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-[13px] font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Continue
        </Button>
      </form>
    </div>
  )
}
