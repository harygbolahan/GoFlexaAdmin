import * as React from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { ForbiddenPage } from "@/pages/errors"

/*
 * MOCK authentication. Nothing is checked against the backend: any email and
 * password signs in, and any six digits pass the 2FA step. The shape mirrors
 * the real flow (password, then a 2FA challenge) so it can be swapped for the
 * /api/v1/auth endpoints later.
 */

export type StaffRole = "admin" | "assistant"

export interface StaffUser {
  name: string
  email: string
  role: StaffRole
}

interface AuthContextValue {
  user: StaffUser | null
  /** Set after the password step, while the 2FA code is awaited. */
  pending: StaffUser | null
  isAdmin: boolean
  beginSignIn: (email: string, role: StaffRole) => void
  completeSignIn: () => void
  cancelSignIn: () => void
  signOut: () => void
}

const STORAGE_KEY = "goflexa-admin-session"

const PROFILES: Record<StaffRole, { name: string; email: string }> = {
  admin: { name: "Mubarak Oyekanmi", email: "admin@goflexa.co" },
  assistant: { name: "Sade Williams", email: "sade@goflexa.co" },
}

function readStored(): StaffUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as StaffUser) : null
  } catch {
    return null
  }
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<StaffUser | null>(readStored)
  const [pending, setPending] = React.useState<StaffUser | null>(null)

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      pending,
      isAdmin: user?.role === "admin",
      beginSignIn: (email, role) =>
        setPending({
          name: PROFILES[role].name,
          email: email.trim() || PROFILES[role].email,
          role,
        }),
      completeSignIn: () => {
        if (!pending) return
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(pending))
        } catch {
          // Storage can be unavailable; the session then lasts until reload.
        }
        setUser(pending)
        setPending(null)
      },
      cancelSignIn: () => setPending(null),
      signOut: () => {
        try {
          localStorage.removeItem(STORAGE_KEY)
        } catch {
          // Nothing to clean up.
        }
        setUser(null)
      },
    }),
    [user, pending]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider")
  return ctx
}

/** Signed-in staff only. */
export function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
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
  const { user } = useAuth()
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}
