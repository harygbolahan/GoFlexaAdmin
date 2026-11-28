import { humanize } from "@/data/common"
import type { AuditEntry } from "@/lib/api/dashboard"

/**
 * Plain-English text, a tone and a link for an audit log entry, e.g.
 * "dev_admin refunded an order". Unknown actions fall back to the action name.
 */

export type AuditTone = "success" | "info" | "warning" | "danger"

const PHRASES: Record<string, string> = {
  "settings.updated": "changed the {subject} settings",
  "fx_rate.updated": "updated the {subject} exchange rate",
  "price_override.created": "added a price override",
  "price_override.updated": "changed a price override",
  "price_override.deleted": "removed a price override",
  "provider.updated": "changed a supplier",
  "provider.cache_cleared": "cleared a supplier's cache",
  "number_service.updated": "showed or hid a number service",
  "number_service.bulk_updated": "showed or hid several number services",
  "popup.created": "added a popup",
  "popup.updated": "changed a popup",
  "popup.deleted": "deleted a popup",
  "banner.created": "added a banner",
  "banner.updated": "changed a banner",
  "banner.deleted": "deleted a banner",
  "tutorial.created": "added a tutorial",
  "tutorial.updated": "changed a tutorial",
  "tutorial.deleted": "deleted a tutorial",
  "broadcast.sent": "sent an announcement",
  "broadcast.cancelled": "stopped an announcement",
  "mail.test_sent": "sent a test email",
  "order.refunded": "refunded an order",
  "order.completed_manually": "completed an order by hand",
  "account_credentials.viewed": "viewed an order's account credentials",
  "esim_profile.viewed": "viewed an order's eSIM profile",
  "deposit.reverified": "rechecked a deposit",
  "wallet.adjusted": "adjusted a wallet",
  "user.updated": "updated a user",
  "user.deleted": "deleted a user",
  "user.restored": "restored a user",
  "user.tier_changed": "changed a user's tier",
  "user.tier_upgraded": "upgraded a user's tier",
  "user.password_changed": "changed a password",
  "user.password_reset": "reset a password",
  "user.admin_granted": "granted admin access",
  "user.admin_revoked": "revoked admin access",
  "user.suspended": "suspended a user",
  "user.unsuspended": "reactivated a user",
  "user.2fa_reset": "reset a user's 2FA",
  "user.password_set": "set a new password for a user",
  "user.password_reset_sent": "sent a password reset code",
  "user.signed_out": "signed a user out everywhere",
  "support.ticket_assigned": "assigned a support ticket",
  "support.ticket_closed": "closed a support ticket",
  "replacement.supplier_pending": "raised a warranty claim with the supplier",
  "replacement.replace": "replaced a reported account",
  "replacement.refund": "refunded a reported account",
  "replacement.reject": "declined a warranty claim",
  "api_access.requested": "asked for API access",
  "api_access.approved": "approved API access",
  "api_access.rejected": "declined an API access request",
  "api_access.revoked": "revoked API access",
  "smm_panel.created": "added an SMM panel",
  "smm_panel.updated": "changed an SMM panel",
  "smm_panel.deleted": "removed an SMM panel",
  "smm_service.updated": "changed a boosting service",
  "esim_package.updated": "changed an eSIM package",
  "smm_service.bulk_updated": "changed several boosting services",
  "data_plan.bulk_updated": "switched several data plans",
  "esim_package.bulk_updated": "changed several eSIM packages",
  "account_listing.updated": "changed an account listing",
  "account_listing.bulk_updated": "showed or hid several account listings",
  "account_category.created": "added an account category",
  "account_category.updated": "changed an account category",
  "account_category.deleted": "removed an account category",
  "account_category_mapping.updated": "changed an account category mapping",
  "devapi.token_created": "created an API token",
  "devapi.token_revoked": "revoked an API token",
  "user.developer_tokens_revoked": "revoked a user's API tokens",
}

const TONES: Record<string, AuditTone> = {
  "order.refunded": "warning",
  "wallet.adjusted": "warning",
  "user.password_reset": "warning",
  "user.admin_granted": "warning",
  "user.admin_revoked": "warning",
  "user.2fa_reset": "warning",
  "user.password_set": "warning",
  "user.signed_out": "warning",
  "user.suspended": "danger",
  "user.unsuspended": "success",
  "deposit.reverified": "warning",
  "user.deleted": "danger",
  "smm_panel.deleted": "danger",
  "account_category.deleted": "danger",
  "price_override.deleted": "danger",
  "replacement.refund": "warning",
  "replacement.reject": "warning",
  "replacement.replace": "success",
  "api_access.approved": "success",
  "api_access.rejected": "warning",
  "api_access.revoked": "danger",
  "devapi.token_revoked": "danger",
  "user.developer_tokens_revoked": "danger",
}

function tone(action: string): AuditTone {
  if (TONES[action]) return TONES[action]
  if (action.endsWith(".created") || action.endsWith(".restored"))
    return "success"
  return "info"
}

function link(entry: AuditEntry): string | undefined {
  const id = entry.subject_id
  if (!id) return undefined
  switch (entry.subject_type) {
    case "order":
      return `/orders/${id}`
    case "user":
      return `/users/${id}`
    case "deposit":
      return `/deposits/${id}`
    case "support_ticket":
      return `/support/${id}`
    case "settings_group":
      return `/settings/${id}`
    case "fx_rate":
      return "/pricing/fx-rates"
    case "price_override":
      return "/pricing/overrides"
    case "number_service":
      return "/numbers"
    case "popup":
      return "/announcements?tab=popups"
    case "banner":
      return "/banners"
    case "tutorial":
      return "/tutorials"
    case "broadcast":
      return "/announcements"
    case "mail_template":
      return "/email-templates"
    case "provider":
      return "/providers"
    case "smm_panel":
      return entry.action.endsWith(".deleted")
        ? "/boosting/panels"
        : `/boosting/panels/${id}`
    case "smm_service":
      return "/boosting/services"
    case "esim_package":
      return "/esim/packages"
    case "account_listing":
      return "/accounts/listings"
    case "account_category":
      return "/accounts/categories"
    case "account_supplier_category":
      return "/accounts/category-mappings"
    case "api_access_request":
      return "/api-access?status=all"
    case "replacement_request": {
      const order = entry.changes?.order
      return typeof order === "string"
        ? `/orders/${order}`
        : "/accounts/replacements?view=all"
    }
    default:
      return undefined
  }
}

export function actorName(entry: AuditEntry): string {
  if (!entry.actor) return "System"
  return entry.actor.full_name?.trim() || entry.actor.username
}

export function describeAudit(entry: AuditEntry): {
  text: string
  tone: AuditTone
  to?: string
} {
  const phrase = PHRASES[entry.action]
  // Group names read in lower case mid-sentence; currency codes stay as they are.
  const subject =
    entry.subject_type === "fx_rate"
      ? (entry.subject_id ?? "")
      : (entry.subject_id ?? "").replace(/[_.]/g, " ")
  const what = phrase
    ? phrase.replace("{subject}", subject).replace(/\s+/g, " ")
    : humanize(entry.action).toLowerCase()
  return {
    text: `${actorName(entry)} ${what}`,
    tone: tone(entry.action),
    to: link(entry),
  }
}
