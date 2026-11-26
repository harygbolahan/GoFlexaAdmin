import * as React from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { resetDisplayCurrency } from "@/lib/api/display-currency"
import { ForbiddenPage } from "@/pages/errors"
import {
  ApiError,
  setTwoFactorRequiredHandler,
  setUnauthenticatedHandler,
  tokenStore,
} from "@/lib/api/client"
import {
  authApi,
  isTwoFactorChallenge,
  type ApiUser,
  type AuthToken,
} from "@/lib/api/auth"

/*
 * Staff sign-in against /api/v1/auth. The login is shared with customers, so
 * the roles are checked here: a non-staff account's token is revoked at once.
 * While the backend enforces staff 2FA (auth.require_staff_2fa) and this
 * account hasn't turned it on, only the 2FA setup screen is reachable.
 */

export type StaffRole = "admin" | "assistant"

export interface StaffUser {
  uuid: string
  username: string
  /** Full name, or the username when none is set. */
  name: string
  email: string
  role: StaffRole
  twoFactorEnabled: boolean
  fullName: string | null
  phone: string | null
  canChangeUsername: boolean
  lastLoginAt: string | null
  createdAt: string | null
}

type Status = "loading" | "signed_out" | "signed_in" | "offline"

interface Challenge {
  ticket: string
  identifier: string
  expiresAt: number
}

interface AuthContextValue {
  status: Status
  user: StaffUser | null
  isAdmin: boolean
  /** Staff 2FA is enforced and off for this account: only /setup-2fa works. */
  needsTwoFactorSetup: boolean
  /** Waiting for the 2FA code after the password step. */
  challenge: Challenge | null
  /** True after a 401 ended the session (expired or revoked token). */
  sessionEnded: boolean
  signIn: (identifier: string, password: string) => Promise<"signed_in" | "two_factor">
  verifyTwoFactor: (code: string) => Promise<void>
  cancelSignIn: () => void
  signOut: (opts?: { all?: boolean }) => Promise<void>
  /** Re-reads /auth/me, e.g. after turning 2FA on or off. */
  refresh: () => Promise<void>
  retry: () => void
}

/** The backend's NOT_STAFF isn't a real code: this app raises it when a customer signs in. */
export const NOT_STAFF = "NOT_STAFF"

function toStaff(u: ApiUser): StaffUser | null {
  const role: StaffRole | null = u.roles.is_admin
    ? "admin"
    : u.roles.is_assistant
      ? "assistant"
      : null
  if (!role) return null
  return {
    uuid: u.uuid,
    username: u.username,
    name: u.full_name?.trim() || u.username,
    email: u.email,
    role,
    twoFactorEnabled: u.two_factor_enabled,
    fullName: u.full_name,
    phone: u.phone,
    canChangeUsername: u.can_change_username,
    lastLoginAt: u.last_login_at,
    createdAt: u.created_at,
  }
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<Status>(() =>
    tokenStore.get() ? "loading" : "signed_out"
  )
  const [user, setUser] = React.useState<StaffUser | null>(null)
  const [needsSetup, setNeedsSetup] = React.useState(false)
  const [challenge, setChallenge] = React.useState<Challenge | null>(null)
  const [sessionEnded, setSessionEnded] = React.useState(false)
  const [bootVersion, setBootVersion] = React.useState(0)

  const clear = React.useCallback(() => {
    tokenStore.clear()
    setUser(null)
    setNeedsSetup(false)
    setStatus("signed_out")
  }, [])

  /** With 2FA off, ask an admin endpoint whether the backend insists on it. */
  const checkTwoFactorRule = React.useCallback(async (staff: StaffUser) => {
    if (staff.twoFactorEnabled) return setNeedsSetup(false)
    try {
      await authApi.probeAdminAccess()
      setNeedsSetup(false)
    } catch (err) {
      setNeedsSetup(err instanceof ApiError && err.code === "TWO_FACTOR_REQUIRED")
    }
  }, [])

  const adopt = React.useCallback(
    async (staff: StaffUser) => {
      setUser(staff)
      await checkTwoFactorRule(staff)
      setSessionEnded(false)
      setStatus("signed_in")
    },
    [checkTwoFactorRule]
  )

  // Restore a stored session.
  React.useEffect(() => {
    if (!tokenStore.get()) return
    let live = true
    authApi.me().then(
      async (me) => {
        if (!live) return
        const staff = toStaff(me)
        if (!staff) {
          await authApi.logout().catch(() => {})
          return clear()
        }
        await adopt(staff)
      },
      (err) => {
        if (!live) return
        if (err instanceof ApiError && err.code === "NETWORK_ERROR") setStatus("offline")
        else clear()
      }
    )
    return () => {
      live = false
    }
  }, [bootVersion, adopt, clear])

  React.useEffect(() => {
    setUnauthenticatedHandler(() => {
      clear()
      setSessionEnded(true)
    })
    setTwoFactorRequiredHandler(() => setNeedsSetup(true))
    return () => {
      setUnauthenticatedHandler(null)
      setTwoFactorRequiredHandler(null)
    }
  }, [clear])

  /** A token from login or 2FA: keep it only if the account is staff. */
  const finish = React.useCallback(
    async (issued: AuthToken) => {
      const staff = toStaff(issued.user)
      if (!staff) {
        await authApi.logout({ token: issued.token }).catch(() => {})
        throw new ApiError(
          "This account doesn't have admin access.",
          NOT_STAFF,
          403
        )
      }
      tokenStore.set(issued.token)
      setChallenge(null)
      await adopt(staff)
    },
    [adopt]
  )

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAdmin: user?.role === "admin",
      needsTwoFactorSetup: needsSetup,
      challenge,
      sessionEnded,
      signIn: async (identifier, password) => {
        const res = await authApi.login(identifier.trim(), password)
        if (isTwoFactorChallenge(res)) {
          setChallenge({
            ticket: res.ticket,
            identifier: identifier.trim(),
            expiresAt: Date.now() + res.expires_in * 1000,
          })
          return "two_factor"
        }
        await finish(res)
        return "signed_in"
      },
      verifyTwoFactor: async (code) => {
        if (!challenge) throw new ApiError("This login has expired. Please sign in again.", "LOGIN_TICKET_INVALID", 401)
        try {
          await finish(await authApi.verifyTwoFactor(challenge.ticket, code))
        } catch (err) {
          if (err instanceof ApiError && err.code === "LOGIN_TICKET_INVALID") setChallenge(null)
          throw err
        }
      },
      cancelSignIn: () => setChallenge(null),
      signOut: async (opts) => {
        await authApi.logout(opts).catch(() => {})
        resetDisplayCurrency()
        clear()
      },
      refresh: async () => {
        const staff = toStaff(await authApi.me())
        if (!staff) return clear()
        setUser(staff)
        await checkTwoFactorRule(staff)
      },
      retry: () => {
        setStatus("loading")
        setBootVersion((v) => v + 1)
      },
    }),
    [status, user, needsSetup, challenge, sessionEnded, finish, clear, checkTwoFactorRule]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider")
  return ctx
}

function Splash({ offline, onRetry }: { offline?: boolean; onRetry?: () => void }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
      {offline ? (
        <>
          <p>We can't reach the server. Check your connection.</p>
          <button
            type="button"
            onClick={onRetry}
            className="font-medium text-primary hover:underline"
          >
            Try again
          </button>
        </>
      ) : (
        <Loader2 className="size-6 animate-spin text-primary" />
      )}
    </div>
  )
}

/** Signed-in staff only; staff who must set up 2FA are sent to /setup-2fa. */
export function RequireAuth() {
  const { status, needsTwoFactorSetup, sessionEnded, retry } = useAuth()
  const location = useLocation()
  if (status === "loading") return <Splash />
  if (status === "offline") return <Splash offline onRetry={retry} />
  if (status !== "signed_in") {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search, sessionEnded }}
      />
    )
  }
  const onSetup = location.pathname === "/setup-2fa"
  if (needsTwoFactorSetup && !onSetup) return <Navigate to="/setup-2fa" replace />
  if (!needsTwoFactorSetup && onSetup) return <Navigate to="/" replace />
  return <Outlet />
}

/** Pages behind the backend's `admin` middleware. Assistants see a 403. */
export function RequireAdmin() {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <ForbiddenPage />
  return <Outlet />
}

/** Sign-in pages: signed-in staff go straight to the dashboard. */
export function GuestOnly() {
  const { status, retry } = useAuth()
  if (status === "loading") return <Splash />
  if (status === "offline") return <Splash offline onRetry={retry} />
  if (status === "signed_in") return <Navigate to="/" replace />
  return <Outlet />
}
