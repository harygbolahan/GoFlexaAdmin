import { ShieldAlert } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "@/auth/auth"
import { TwoFactorSetupFlow } from "@/components/auth/two-factor-setup"
import { useToast } from "@/components/ui/toast"
import { usePageTitle } from "@/lib/hooks"

/**
 * Shown instead of the console while staff 2FA is enforced and this account
 * hasn't turned it on. Every admin endpoint refuses it until then.
 */
export function SetupTwoFactorPage() {
  usePageTitle("Set up two-factor")
  const { user, refresh, signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  return (
    <div>
      <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-warning/14 text-warning">
        <ShieldAlert className="size-5" />
      </span>
      <h1 className="font-heading text-2xl font-semibold">Turn on two-factor</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Staff accounts must use an authenticator app. Set it up for {user?.email} to open the console.
      </p>
      <TwoFactorSetupFlow
        onDone={async () => {
          await refresh()
          toast.success("Two-factor authentication is on")
          navigate("/", { replace: true })
        }}
      />
      <p className="mt-8 text-center text-[13px] text-muted-foreground">
        <button
          type="button"
          onClick={async () => {
            await signOut()
            navigate("/login", { replace: true })
          }}
          className="font-medium text-primary hover:underline"
        >
          Sign out
        </button>
      </p>
    </div>
  )
}
