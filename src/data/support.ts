import { ago, daysAgo, fakeUuid } from "@/data/common"
import { ORDERS } from "@/data/orders"

/* Support tickets, account replacements and the audit log. */

/* --------------------------------- Tickets -------------------------------- */

export type TicketStatus =
  "open" | "awaiting_staff" | "awaiting_user" | "closed"
export const TICKET_STATUSES: TicketStatus[] = [
  "open",
  "awaiting_staff",
  "awaiting_user",
  "closed",
]

export const TICKET_CATEGORIES = [
  { key: "order", label: "Order issue" },
  { key: "deposit", label: "Deposit / wallet" },
  { key: "account", label: "My account" },
  { key: "developer", label: "Developer API" },
  { key: "other", label: "Something else" },
]

export interface TicketMessage {
  id: number
  is_staff: boolean
  author: string
  body: string
  attachments: { name: string; mime: string; size: number }[]
  created_at: string
}

export interface Ticket {
  uuid: string
  subject: string
  category: string
  status: TicketStatus
  user_id: number
  /** Staff user id the ticket is assigned to. */
  assigned_to: number | null
  order_uuid: string | null
  last_reply_at: string
  closed_at: string | null
  created_at: string
  messages: TicketMessage[]
}

type Msg = [
  staff: boolean,
  author: string,
  body: string,
  minutesAgo: number,
  files?: string[],
]

function ticket(
  n: number,
  subject: string,
  category: string,
  status: TicketStatus,
  user_id: number,
  assigned_to: number | null,
  order_uuid: string | null,
  messages: Msg[]
): Ticket {
  const built: TicketMessage[] = messages.map(
    ([is_staff, author, body, minutesAgo, files], i) => ({
      id: n * 10 + i,
      is_staff,
      author,
      body,
      attachments: (files ?? []).map((name) => ({
        name,
        mime: name.endsWith(".pdf") ? "application/pdf" : "image/png",
        size: 184_000 + i * 12_000,
      })),
      created_at: ago(minutesAgo),
    })
  )
  return {
    uuid: fakeUuid(4, n),
    subject,
    category,
    status,
    user_id,
    assigned_to,
    order_uuid,
    last_reply_at: built[built.length - 1].created_at,
    closed_at: status === "closed" ? built[built.length - 1].created_at : null,
    created_at: built[0].created_at,
    messages: built,
  }
}

export const TICKETS: Ticket[] = [
  ticket(
    1,
    "eSIM not activating",
    "order",
    "awaiting_staff",
    4,
    null,
    ORDERS[1].uuid,
    [
      [
        false,
        "danmensah",
        "I bought the Europe eSIM two hours ago but it still shows 'ready'. I scanned the QR twice and nothing happens on my iPhone.",
        130,
        ["screenshot-settings.png"],
      ],
    ]
  ),
  ticket(2, "Deposit not credited", "deposit", "awaiting_staff", 11, 2, null, [
    [
      false,
      "sam_osei",
      "I paid $60 by card but my wallet balance did not change. Reference BCH-88257.",
      1480,
      ["receipt.pdf"],
    ],
    [
      true,
      "Support",
      "Hi Samuel, thanks for reaching out. We can see the payment and it is under review. We will update you shortly.",
      1400,
    ],
    [false, "sam_osei", "Okay, thank you. How long will it take?", 1380],
  ]),
  ticket(
    3,
    "Number received no code",
    "order",
    "awaiting_user",
    7,
    1,
    ORDERS[5].uuid,
    [
      [
        false,
        "tunde_dev",
        "Order failed but I think I was charged twice.",
        760,
      ],
      [
        true,
        "Support",
        "We checked: the order failed at the supplier and your wallet was refunded automatically. Can you confirm the balance on your side?",
        700,
      ],
    ]
  ),
  ticket(4, "How do I get an API token?", "developer", "closed", 14, 2, null, [
    [
      false,
      "aisha_l",
      "I upgraded to API user. Where do I create a token?",
      3000,
    ],
    [
      true,
      "Support",
      "Go to Developer > Tokens in your account and create one. Keep the secret safe, it is shown once.",
      2950,
    ],
    [false, "aisha_l", "Found it, thanks!", 2900],
  ]),
  ticket(5, "Account suspended by mistake?", "account", "open", 8, null, null, [
    [
      false,
      "ngozi",
      "My account was suspended and I do not know why. Please help.",
      4200,
    ],
  ]),
  ticket(
    6,
    "Facebook account login failed",
    "order",
    "awaiting_staff",
    9,
    1,
    ORDERS[19].uuid,
    [
      [
        false,
        "ibrahim",
        "The Facebook account from my last order asks for a checkpoint on login. Warranty applies, please replace.",
        300,
        ["checkpoint.png"],
      ],
      [
        true,
        "Sade",
        "We have opened a replacement request with the supplier.",
        260,
      ],
      [false, "ibrahim", "Any update? It has been four hours.", 40],
    ]
  ),
  ticket(7, "Change my email address", "account", "closed", 5, 2, null, [
    [false, "fatima_b", "Can I change the email on my account?", 6000],
    [
      true,
      "Support",
      "For security we update it after verifying ownership. We sent a code to your current email.",
      5950,
    ],
  ]),
  ticket(
    8,
    "Boost order stuck at 0 remains",
    "order",
    "open",
    3,
    null,
    ORDERS[21].uuid,
    [
      [
        false,
        "amara",
        "X followers order is marked 'needs review' for a day now.",
        900,
      ],
    ]
  ),
  ticket(9, "Question about reseller pricing", "other", "closed", 10, 1, null, [
    [false, "gracen", "How much does the reseller upgrade cost?", 9000],
    [
      true,
      "Support",
      "The current upgrade price is shown on the Tiers page in your account.",
      8900,
    ],
  ]),
]

export const ticketByUuid = (uuid: string) =>
  TICKETS.find((t) => t.uuid === uuid)

export const ticketsForUser = (userId: number) =>
  TICKETS.filter((t) => t.user_id === userId)

/* ------------------------------ Replacements ------------------------------ */

export type ReplacementStatus =
  "open" | "supplier_pending" | "replaced" | "refunded" | "rejected"
export const REPLACEMENT_STATUSES: ReplacementStatus[] = [
  "open",
  "supplier_pending",
  "replaced",
  "refunded",
  "rejected",
]

export interface Replacement {
  id: number
  order_uuid: string
  provider_id: number
  supplier_order_ref: string
  credential_position: number
  credential_status: "delivered" | "reported" | "replaced" | "refunded"
  user_id: number
  reason: string
  status: ReplacementStatus
  admin_note: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
}

const logs = ORDERS.filter((o) => o.vertical === "logs")

export const REPLACEMENTS: Replacement[] = [
  {
    id: 1,
    order_uuid: logs[3].uuid,
    provider_id: logs[3].provider_id,
    supplier_order_ref: logs[3].provider_reference ?? "ACC-0",
    credential_position: 1,
    credential_status: "reported",
    user_id: logs[3].user_id,
    reason: "Facebook asks for a checkpoint on first login.",
    status: "open",
    admin_note: null,
    resolved_by: null,
    resolved_at: null,
    created_at: ago(270),
  },
  {
    id: 2,
    order_uuid: logs[4].uuid,
    provider_id: logs[4].provider_id,
    supplier_order_ref: logs[4].provider_reference ?? "ACC-0",
    credential_position: 1,
    credential_status: "reported",
    user_id: logs[4].user_id,
    reason: "Password in the credentials is wrong.",
    status: "supplier_pending",
    admin_note: "Waiting on Supplier A to confirm the replacement stock.",
    resolved_by: null,
    resolved_at: null,
    created_at: ago(1500),
  },
  {
    id: 3,
    order_uuid: logs[1].uuid,
    provider_id: logs[1].provider_id,
    supplier_order_ref: logs[1].provider_reference ?? "ACC-0",
    credential_position: 1,
    credential_status: "refunded",
    user_id: logs[1].user_id,
    reason: "Account was suspended within 3 hours.",
    status: "refunded",
    admin_note: "Supplier had no stock left. Refunded to wallet.",
    resolved_by: "mubarak",
    resolved_at: daysAgo(1),
    created_at: daysAgo(2),
  },
  {
    id: 4,
    order_uuid: logs[3].uuid,
    provider_id: logs[3].provider_id,
    supplier_order_ref: logs[3].provider_reference ?? "ACC-0",
    credential_position: 1,
    credential_status: "replaced",
    user_id: logs[3].user_id,
    reason: "2FA code not accepted.",
    status: "replaced",
    admin_note: "Replacement account sent.",
    resolved_by: "sade",
    resolved_at: daysAgo(4),
    created_at: daysAgo(5),
  },
  {
    id: 5,
    order_uuid: logs[0].uuid,
    provider_id: logs[0].provider_id,
    supplier_order_ref: logs[0].provider_reference ?? "ACC-0",
    credential_position: 1,
    credential_status: "delivered",
    user_id: logs[0].user_id,
    reason: "I changed my mind about this account.",
    status: "rejected",
    admin_note: "Not covered by the warranty.",
    resolved_by: "sade",
    resolved_at: daysAgo(6),
    created_at: daysAgo(7),
  },
]

/* -------------------------------- Audit log -------------------------------- */

export interface AuditLog {
  id: number
  action: string
  actor: {
    id: number
    username: string
    full_name: string
    email: string
  } | null
  subject_type: string
  subject_id: string
  /** field -> [old, new] */
  changes: Record<string, [unknown, unknown]> | null
  ip: string
  user_agent: string
  created_at: string
}

const ADMIN = {
  id: 1,
  username: "mubarak",
  full_name: "Mubarak Oyekanmi",
  email: "admin@goflexa.co",
}
const ASSIST = {
  id: 2,
  username: "sade",
  full_name: "Sade Williams",
  email: "sade@goflexa.co",
}
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0"

const audit = (
  id: number,
  action: string,
  actor: AuditLog["actor"],
  subject_type: string,
  subject_id: string,
  changes: AuditLog["changes"],
  minutesAgo: number
): AuditLog => ({
  id,
  action,
  actor,
  subject_type,
  subject_id,
  changes,
  ip: actor?.id === 2 ? "102.89.34.11" : "102.89.34.10",
  user_agent: UA,
  created_at: ago(minutesAgo),
})

export const AUDIT_LOGS: AuditLog[] = [
  audit(
    20,
    "price_override.updated",
    ADMIN,
    "PriceOverride",
    "3",
    { markup_value: ["25", "30"] },
    38
  ),
  audit(
    19,
    "user.suspended",
    ADMIN,
    "User",
    "8",
    { status: ["active", "suspended"], reason: [null, "Chargeback dispute"] },
    120
  ),
  audit(
    18,
    "fx_rate.updated",
    ADMIN,
    "FxRate",
    "NGN",
    { units_per_usd: ["1598.00", "1612.40"] },
    180
  ),
  audit(
    17,
    "order.refunded",
    ADMIN,
    "Order",
    ORDERS[8].uuid,
    { status: ["completed", "refunded"], refunded: [null, "12.50"] },
    1175
  ),
  audit(
    16,
    "wallet.adjusted",
    ADMIN,
    "Wallet",
    "4",
    {
      balance: ["55.10", "60.10"],
      reason: [null, "Compensation for failed eSIM activation"],
    },
    4320
  ),
  audit(
    15,
    "settings.updated",
    ADMIN,
    "Settings",
    "payments",
    { min_deposit_usd: ["5", "10"], cryptomus_enabled: [false, true] },
    1500
  ),
  audit(
    14,
    "user.tier_changed",
    ASSIST,
    "User",
    "9",
    { tier: ["end_user", "reseller"] },
    2000
  ),
  audit(
    13,
    "provider.updated",
    ADMIN,
    "Provider",
    "4",
    { is_enabled: [true, false] },
    2900
  ),
  audit(
    12,
    "settings.updated",
    ADMIN,
    "Settings",
    "brand",
    { name: ["Flexa", "GoFlexa"], colors: ["{…}", "{…}"] },
    4000
  ),
  audit(
    11,
    "deposit.reverified",
    ADMIN,
    "Deposit",
    "7",
    { status: ["pending", "needs_review"] },
    4400
  ),
  audit(
    10,
    "user.two_factor_reset",
    ASSIST,
    "User",
    "5",
    { two_factor_enabled: [true, false] },
    5800
  ),
  audit(
    9,
    "replacement.resolved",
    ASSIST,
    "ReplacementRequest",
    "4",
    { status: ["open", "replaced"] },
    5900
  ),
  audit(
    8,
    "order.completed",
    ADMIN,
    "Order",
    ORDERS[18].uuid,
    {
      status: ["needs_review", "completed"],
      reason: [null, "Confirmed with supplier"],
    },
    7000
  ),
  audit(
    7,
    "price_override.created",
    ADMIN,
    "PriceOverride",
    "5",
    { markup_type: [null, "flat"], markup_value: [null, "0.25"] },
    7200
  ),
  audit(
    6,
    "user.restored",
    ADMIN,
    "User",
    "13",
    { deleted_at: ["2026-11-09", null] },
    8600
  ),
  audit(
    5,
    "boosting.panel_synced",
    ADMIN,
    "SmmPanel",
    "1",
    { services: [398, 412] },
    8700
  ),
  audit(
    4,
    "settings.updated",
    ADMIN,
    "Settings",
    "features",
    { maintenance: [true, false] },
    10000
  ),
  audit(
    3,
    "user.updated",
    ADMIN,
    "User",
    "7",
    { daily_limit_usd: ["2000", "5000"] },
    11500
  ),
  audit(
    2,
    "provider.updated",
    ADMIN,
    "Provider",
    "2",
    { label: ["Server 3", "Server 2"], display_order: [3, 2] },
    12500
  ),
  audit(1, "auth.login", ADMIN, "User", "1", null, 14400),
]

export const auditForUser = (userId: number): AuditLog[] =>
  AUDIT_LOGS.filter(
    (a) =>
      (a.subject_type === "User" && a.subject_id === String(userId)) ||
      a.actor?.id === userId
  )
