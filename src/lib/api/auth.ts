import { api } from "@/lib/api/client"

/** GET /auth/me (backend UserResource). */
export interface ApiUser {
  uuid: string
  username: string
  full_name: string | null
  email: string
  email_verified: boolean
  phone: string | null
  level: { key: string; name: string; discount_pct: string }
  total_spent: { amount: string; currency: string }
  api_enabled: boolean
  status: string
  roles: { is_admin: boolean; is_assistant: boolean }
  two_factor_enabled: boolean
  /** False once the one allowed username change is used. */
  can_change_username: boolean
  last_login_at: string | null
  created_at: string | null
}

export interface AuthToken {
  token: string
  token_type: "Bearer"
  /** Staff tokens last auth.staff_token_ttl_hours (12 by default). */
  expires_at: string | null
  user: ApiUser
}

export interface TwoFactorChallenge {
  requires_2fa: true
  ticket: string
  /** Seconds the ticket stays valid. */
  expires_in: number
}

export interface TwoFactorSetup {
  secret: string
  otpauth_url: string
}

/** Shown in the session list on the backend; lets staff tell the admin panel apart. */
const DEVICE_NAME = "admin-panel"

export const isTwoFactorChallenge = (
  r: AuthToken | TwoFactorChallenge
): r is TwoFactorChallenge => "requires_2fa" in r && r.requires_2fa === true

export const authApi = {
  /** `identifier` is an email or a username. */
  login: (identifier: string, password: string) =>
    api<AuthToken | TwoFactorChallenge>("/auth/login", {
      method: "POST",
      body: { identifier, password, device_name: DEVICE_NAME },
      token: false,
    }),

  /** `code` is an authenticator code or a recovery code. */
  verifyTwoFactor: (ticket: string, code: string) =>
    api<AuthToken>("/auth/2fa/verify", {
      method: "POST",
      body: { ticket, code, device_name: DEVICE_NAME },
      token: false,
    }),

  me: (token?: string) => api<ApiUser>("/auth/me", token ? { token } : {}),

  /** Name, phone and (once, when allowed) username. Email can't be changed here. */
  updateProfile: (changes: {
    full_name?: string
    phone?: string | null
    username?: string
  }) => api<ApiUser>("/auth/me", { method: "PATCH", body: changes }),

  /** `all` signs out every device. Pass `token` to revoke one that isn't stored. */
  logout: (opts: { all?: boolean; token?: string } = {}) =>
    api<{ logged_out: true }>("/auth/logout", {
      method: "POST",
      query: opts.all ? { all: 1 } : undefined,
      ...(opts.token ? { token: opts.token } : {}),
    }),

  forgotPassword: (email: string) =>
    api<{ message: string }>("/auth/password/forgot", {
      method: "POST",
      body: { email },
      token: false,
    }),

  resetPassword: (
    email: string,
    code: string,
    password: string,
    password_confirmation: string
  ) =>
    api<unknown>("/auth/password/reset", {
      method: "POST",
      body: { email, code, password, password_confirmation },
      token: false,
    }),

  /** Signs out every other device. */
  changePassword: (
    current_password: string,
    password: string,
    password_confirmation: string
  ) =>
    api<unknown>("/auth/password", {
      method: "POST",
      body: { current_password, password, password_confirmation },
    }),

  /** Step 1: a new secret (not active until confirmed). */
  setupTwoFactor: (password: string) =>
    api<TwoFactorSetup>("/auth/2fa/setup", {
      method: "POST",
      body: { password },
    }),

  /** Step 2: turns 2FA on; the recovery codes are shown once. */
  confirmTwoFactor: (code: string) =>
    api<{ enabled: true; recovery_codes: string[] }>("/auth/2fa/confirm", {
      method: "POST",
      body: { code },
    }),

  disableTwoFactor: (password: string, code: string) =>
    api<{ enabled: false }>("/auth/2fa/disable", {
      method: "POST",
      body: { password, code },
    }),

  regenerateRecoveryCodes: (password: string) =>
    api<{ recovery_codes: string[] }>("/auth/2fa/recovery-codes", {
      method: "POST",
      body: { password },
    }),

  /**
   * A cheap staff-level call: answers 403 TWO_FACTOR_REQUIRED when staff 2FA is
   * enforced and this account hasn't turned it on.
   */
  probeAdminAccess: () =>
    api<unknown>("/admin/users", { query: { per_page: 1 } }),
}
