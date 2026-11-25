import { Badge, type BadgeTone } from "@/components/ui/kit"
import { humanize } from "@/data/common"

/** One place that decides how every status in the backend looks. */
const TONES: Record<string, BadgeTone> = {
  // orders
  pending: "warning",
  active: "info",
  completed: "success",
  cancelled: "neutral",
  refunded: "neutral",
  failed: "danger",
  needs_review: "warning",
  // deposits
  paid: "success",
  underpaid: "warning",
  expired: "neutral",
  // tickets
  open: "warning",
  awaiting_staff: "warning",
  awaiting_user: "info",
  closed: "neutral",
  // replacements
  supplier_pending: "info",
  replaced: "success",
  rejected: "danger",
  // API access requests
  approved: "success",
  revoked: "neutral",
  // users and catalogue
  suspended: "danger",
  enabled: "success",
  disabled: "neutral",
  hidden: "neutral",
  listed: "success",
  // credentials
  delivered: "success",
  reported: "warning",
}

export function StatusBadge({
  status,
  tone,
  label,
}: {
  status: string
  tone?: BadgeTone
  label?: string
}) {
  return (
    <Badge tone={tone ?? TONES[status] ?? "neutral"} dot>
      {label ?? humanize(status)}
    </Badge>
  )
}

/** Enabled / disabled pill for toggles in tables. */
export function EnabledBadge({
  enabled,
  on = "Enabled",
  off = "Disabled",
}: {
  enabled: boolean
  on?: string
  off?: string
}) {
  return (
    <Badge tone={enabled ? "success" : "neutral"} dot>
      {enabled ? on : off}
    </Badge>
  )
}
