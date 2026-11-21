import {
  ago,
  fakeUuid,
  round2,
  round4,
  shortId,
  type UserTier,
  type Vertical,
} from "@/data/common"
import { providerById } from "@/data/catalog"
import { userById } from "@/data/users"

export type OrderStatus =
  | "pending"
  | "active"
  | "completed"
  | "cancelled"
  | "refunded"
  | "failed"
  | "needs_review"

export type OrderActor = "system" | "user" | "admin" | "webhook" | "cron"

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "active",
  "completed",
  "cancelled",
  "refunded",
  "failed",
  "needs_review",
]

export interface OrderEvent {
  id: number
  from_status: OrderStatus | null
  to_status: OrderStatus
  actor: OrderActor
  actor_id: number | null
  note: string | null
  created_at: string
}

/** Mirrors AdminOrderResource. */
export interface Order {
  uuid: string
  user_id: number
  vertical: Vertical
  provider_id: number
  description: string
  status: OrderStatus
  quantity: number
  unit_price: number
  total_price: number
  cost_usd: number
  margin: number
  refunded: number | null
  tier_at_purchase: UserTier
  service_key: string
  provider_reference: string | null
  client_reference: string
  idempotency_key: string
  failure_reason: string | null
  check_attempts: number
  next_check_at: string | null
  created_at: string
  completed_at: string | null
  refunded_at: string | null
  /** Vertical-specific block (`details` in the API). */
  details: Record<string, string | number | boolean>
  events: OrderEvent[]
}

type Seed = [
  userId: number,
  vertical: Vertical,
  description: string,
  status: OrderStatus,
  quantity: number,
  total: number,
  providerId: number,
  minutesAgo: number,
]

const SEEDS: Seed[] = [
  [
    3,
    "numbers",
    "US number · Telegram verification",
    "completed",
    1,
    1.85,
    1,
    140,
  ],
  [4, "esim", "eSIM Europe 5GB / 30 days", "active", 1, 14.5, 11, 160],
  [5, "boosting", "Instagram followers x1,000", "completed", 1000, 6.2, 5, 190],
  [6, "logs", "Aged Facebook account (2019)", "pending", 1, 9.0, 12, 205],
  [12, "data", "MTN 10GB / 30 days", "completed", 1, 4.75, 8, 245],
  [7, "numbers", "UK number · WhatsApp", "failed", 1, 2.4, 2, 820],
  [10, "boosting", "TikTok likes x5,000", "completed", 5000, 8.9, 5, 930],
  [11, "esim", "eSIM USA 10GB / 30 days", "completed", 1, 22.0, 11, 1090],
  [8, "logs", "Twitter/X account, 1k followers", "refunded", 1, 12.5, 13, 1175],
  [9, "data", "MTN 5GB / 30 days", "completed", 1, 1.6, 8, 1250],
  [
    3,
    "numbers",
    "CA number · Google verification",
    "completed",
    1,
    1.2,
    3,
    1330,
  ],
  [4, "boosting", "YouTube views x10,000", "active", 10000, 15.0, 5, 1420],
  [12, "esim", "eSIM Global 3GB / 15 days", "completed", 1, 11.0, 11, 1530],
  [13, "logs", "Gmail PVA bundle x10", "needs_review", 10, 7.5, 13, 1600],
  [14, "numbers", "DE number · Binance", "failed", 1, 2.9, 1, 1655],
  [9, "data", "Airtel 20GB / 30 days", "completed", 1, 8.4, 9, 1700],
  [3, "boosting", "Telegram members x2,000", "completed", 2000, 5.6, 6, 2000],
  [7, "numbers", "US number · Discord", "completed", 1, 1.1, 1, 2160],
  [11, "esim", "eSIM Asia 5GB / 30 days", "needs_review", 1, 16.5, 11, 2230],
  [
    9,
    "logs",
    "Instagram account, 5k followers",
    "completed",
    1,
    18.0,
    12,
    2300,
  ],
  [
    7,
    "numbers",
    "US number · Telegram verification",
    "cancelled",
    1,
    1.85,
    1,
    2500,
  ],
  [3, "boosting", "X followers x500", "needs_review", 500, 5.1, 6, 2650],
  [10, "data", "Glo 2.9GB / 30 days", "pending", 1, 1.1, 8, 2700],
  [14, "boosting", "Instagram likes x2,000", "completed", 2000, 1.3, 5, 2850],
  [5, "numbers", "US number · Instagram", "completed", 1, 1.4, 3, 3000],
  [
    9,
    "numbers",
    "US number · Telegram verification",
    "completed",
    1,
    1.85,
    1,
    3200,
  ],
  [3, "logs", "Aged Facebook account (2019)", "completed", 1, 9.0, 12, 4300],
  [4, "data", "MTN 2GB / 30 days", "completed", 1, 0.9, 8, 4500],
  [
    9,
    "boosting",
    "Instagram followers x3,000",
    "completed",
    3000,
    17.4,
    5,
    5800,
  ],
  [3, "esim", "eSIM UK 5GB / 30 days", "completed", 1, 11.3, 11, 7200],
]

const COST_RATIO: Record<Vertical, number> = {
  numbers: 0.72,
  boosting: 0.68,
  data: 0.88,
  esim: 0.74,
  logs: 0.72,
}

const REF_PREFIX: Record<Vertical, string> = {
  numbers: "DSY",
  boosting: "SMM",
  data: "VTU",
  esim: "ESM",
  logs: "ACC",
}

const FAILURES = [
  "Supplier returned: no numbers available for this service.",
  "Supplier timeout after 3 attempts. Wallet refunded automatically.",
]

function buildDetails(
  vertical: Vertical,
  description: string,
  n: number,
  quantity: number,
  status: OrderStatus
): Order["details"] {
  switch (vertical) {
    case "numbers":
      return {
        type: "verification",
        number: `+1 415 555 ${String(1000 + n * 37).slice(-4)}`,
        service: description.split("·")[1]?.trim() ?? "Other",
        state:
          status === "completed"
            ? "received"
            : status === "failed" || status === "cancelled"
              ? "ended"
              : "waiting",
        code: status === "completed" ? String(100000 + n * 7919).slice(-6) : "",
      }
    case "boosting":
      return {
        link: "https://instagram.com/goflexa.demo",
        order_type: "default",
        panel_order_id: String(880000 + n * 17),
        start_count: 1200 + n * 11,
        remains: status === "completed" ? 0 : Math.round(quantity * 0.6),
      }
    case "data":
      return {
        phone: `0803${String(1000000 + n * 7331).slice(-7)}`,
        network: description.split(" ")[0],
        plan: description,
      }
    case "esim":
      return {
        package: description,
        iccid: `8944${String(100000000000 + n * 99991).slice(-12)}`,
        profile_state: status === "completed" ? "installed" : "ready",
      }
    case "logs":
      return {
        credentials: quantity,
        delivered: status === "completed" || status === "refunded",
        warranty_until: ago(-60 * 48),
      }
  }
}

function buildEvents(
  status: OrderStatus,
  createdMinutesAgo: number,
  n: number
): OrderEvent[] {
  const events: OrderEvent[] = []
  let id = n * 10
  let prev: OrderStatus | null = null
  let t = createdMinutesAgo
  const push = (
    to: OrderStatus,
    actor: OrderActor,
    note: string | null = null,
    actor_id: number | null = null,
    step = 1
  ) => {
    events.push({
      id: ++id,
      from_status: prev,
      to_status: to,
      actor,
      actor_id,
      note,
      created_at: ago(Math.max(1, t)),
    })
    prev = to
    t -= step
  }

  push("pending", "user", "Order placed from the wallet.")
  switch (status) {
    case "pending":
      break
    case "active":
      push("active", "system", "Sent to supplier.")
      break
    case "completed":
      push("active", "system", "Sent to supplier.")
      push("completed", "cron", "Supplier confirmed delivery.", null, 2)
      break
    case "failed":
      push("failed", "system", FAILURES[n % FAILURES.length])
      break
    case "cancelled":
      push("active", "system", "Sent to supplier.")
      push("cancelled", "user", "Cancelled by the customer.", null, 3)
      break
    case "refunded":
      push("active", "system", "Sent to supplier.")
      push("completed", "cron", "Supplier confirmed delivery.", null, 2)
      push("refunded", "admin", "Refund approved after customer report.", 1, 5)
      break
    case "needs_review":
      push("active", "system", "Sent to supplier.")
      push(
        "needs_review",
        "cron",
        "Supplier status unknown after 12 checks. Manual review needed.",
        null,
        3
      )
      break
  }
  return events
}

export const ORDERS: Order[] = SEEDS.map((seed, i) => {
  const [
    userId,
    vertical,
    description,
    status,
    quantity,
    total,
    providerId,
    minutesAgo,
  ] = seed
  const n = i + 1
  const user = userById(userId)!
  const uuid = fakeUuid(2, 100 + n)
  const cost = round4(total * COST_RATIO[vertical])
  const events = buildEvents(status, minutesAgo, n)
  const last = events[events.length - 1]
  const terminal =
    status === "completed" || status === "refunded" || status === "cancelled"
  const hasSupplierRef = status !== "pending" && status !== "failed"
  return {
    uuid,
    user_id: userId,
    vertical,
    provider_id: providerId,
    description,
    status,
    quantity,
    unit_price: round4(total / quantity),
    total_price: total,
    cost_usd: cost,
    margin: round4(total - cost),
    refunded:
      status === "refunded" || status === "cancelled" || status === "failed"
        ? total
        : null,
    tier_at_purchase: user.tier,
    service_key: `${vertical}:${providerById(providerId)?.slug}:${n}`,
    provider_reference: hasSupplierRef
      ? `${REF_PREFIX[vertical]}-${700000 + n * 313}`
      : null,
    client_reference: `gf_${shortId(uuid).toLowerCase()}`,
    idempotency_key: `idem_${(0xabc000 + n * 4099).toString(16)}`,
    failure_reason: status === "failed" ? last.note : null,
    check_attempts:
      status === "active"
        ? 3
        : status === "needs_review"
          ? 12
          : terminal
            ? 4
            : 0,
    next_check_at: status === "active" ? ago(-2) : null,
    created_at: ago(minutesAgo),
    completed_at:
      status === "completed" || status === "refunded" ? last.created_at : null,
    refunded_at: status === "refunded" ? last.created_at : null,
    details: buildDetails(vertical, description, n, quantity, status),
    events,
  }
})

export const orderByUuid = (uuid: string): Order | undefined =>
  ORDERS.find((o) => o.uuid === uuid)

export const ordersByUser = (userId: number): Order[] =>
  ORDERS.filter((o) => o.user_id === userId)

export const orderTotalForUser = (userId: number): number =>
  round2(
    ordersByUser(userId)
      .filter(
        (o) =>
          o.status !== "failed" &&
          o.status !== "cancelled" &&
          o.status !== "refunded"
      )
      .reduce((sum, o) => sum + o.total_price, 0)
  )
