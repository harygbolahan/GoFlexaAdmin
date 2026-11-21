import * as React from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input, Segmented } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { useAuth, type StaffRole } from "@/auth/auth"
import { wait } from "@/data/common"
import { usePageTitle } from "@/lib/hooks"

export function LoginPage() {
  usePageTitle("Sign in")
  const { beginSignIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [role, setRole] = React.useState<StaffRole>("admin")
  const [email, setEmail] = React.useState("admin@goflexa.co")
  const [password, setPassword] = React.useState("password")
  const [show, setShow] = React.useState(false)
  const [errors, setErrors] = React.useState<{
    email?: string
    password?: string
  }>({})
  const [busy, setBusy] = React.useState(false)

  const pickRole = (next: StaffRole) => {
    setRole(next)
    setEmail(next === "admin" ? "admin@goflexa.co" : "sade@goflexa.co")
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const found: typeof errors = {}
    if (!/^\S+@\S+\.\S+$/.test(email))
      found.email = "Enter a valid email address."
    if (!password) found.password = "Enter your password."
    setErrors(found)
    if (found.email || found.password) return
    setBusy(true)
    await wait(700)
    beginSignIn(email, role)
    navigate("/login/two-factor", { state: { from } })
  }

  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Admin sign in</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Use your staff account to continue.
      </p>

      <Notice className="mt-6" title="Demo mode">
        Any email and password work. Pick a role to see what each one can open.
      </Notice>

      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <span className="text-[13px] font-medium">Demo role</span>
          <div>
            <Segmented
              label="Demo role"
              value={role}
              onChange={pickRole}
              options={[
                { value: "admin", label: "Admin" },
                { value: "assistant", label: "Assistant" },
              ]}
            />
          </div>
        </div>

        <Field label="Email" error={errors.email}>
          <Input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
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
