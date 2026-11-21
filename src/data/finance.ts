import {
  ago,
  daysAgo,
  fakeUuid,
  round2,
  round4,
  type UserTier,
  type Vertical,
} from "@/data/common"
import { ORDERS } from "@/data/orders"
import { USERS } from "@/data/users"

/* Deposits, wallet ledger, FX rates and pricing (mirrors the Payments, Wallet, Fx and Pricing domains). */

/* -------------------------------- Deposits -------------------------------- */

export type DepositStatus =
  "pending" | "paid" | "underpaid" | "failed" | "expired" | "needs_review"
export type Gateway = "cryptomus" | "bachs"

export const DEPOSIT_STATUSES: DepositStatus[] = [
  "pending",
  "paid",
  "underpaid",
  "failed",
  "expired",
  "needs_review",
]

export interface PaymentEvent {
  id: number
  gateway: Gateway
  event_id: string
  event_type: string
  signature_valid: boolean
  result: string
  ip: string
  created_at: string
  payload: Record<string, string | number | boolean | null>
}

/** Mirrors AdminDepositResource. */
export interface Deposit {
  id: number
  uuid: string
  user_id: number
  gateway: Gateway
  status: DepositStatus
  requested_amount: number
  requested_currency: string
  paid_amount: number | null
  paid_currency: string | null
  credited: number | null
  fee: number | null
  network: string | null
  address: string | null
  gateway_reference: string
  provider_status: string
  ledger_reference: string | null
  fx_rate: number | null
  expires_at: string
  created_at: string
  updated_at: string
  last_checked_at: string | null
  events: PaymentEvent[]
}

type DepositSeed = [
  userId: number,
  gateway: Gateway,
  status: DepositStatus,
  requested: number,
  currency: string,
  network: string | null,
  minutesAgo: number,
]

const DEPOSIT_SEEDS: DepositSeed[] = [
  [3, "cryptomus", "paid", 250, "USD", "TRON (TRC20)", 70],
  [4, "bachs", "pending", 25, "USD", null, 150],
  [9, "cryptomus", "paid", 500, "USD", "TRON (TRC20)", 380],
  [7, "cryptomus", "underpaid", 100, "USD", "BSC (BEP20)", 520],
  [5, "bachs", "paid", 40, "USD", null, 900],
  [10, "cryptomus", "expired", 20, "USD", "TRON (TRC20)", 1300],
  [11, "bachs", "needs_review", 60, "USD", null, 1550],
  [12, "bachs", "paid", 25, "USD", null, 2000],
  [3, "cryptomus", "paid", 150, "USD", "Ethereum (ERC20)", 2900],
  [14, "cryptomus", "failed", 75, "USD", "TRON (TRC20)", 3300],
  [9, "bachs", "paid", 120, "USD", null, 4400],
  [6, "cryptomus", "pending", 15, "USD", "TRON (TRC20)", 4900],
  [7, "cryptomus", "paid", 200, "USD", "BSC (BEP20)", 6000],
  [4, "bachs", "paid", 30, "USD", null, 7200],
  [8, "cryptomus", "paid", 90, "USD", "TRON (TRC20)", 8700],
  [3, "cryptomus", "paid", 300, "USD", "TRON (TRC20)", 10000],
]

const GATEWAY_STATUS: Record<DepositStatus, string> = {
  pending: "check",
  paid: "paid",
  underpaid: "paid_over",
  failed: "fail",
  expired: "cancel",
  needs_review: "process",
}

function depositEvents(
  gateway: Gateway,
  status: DepositStatus,
  ref: string,
  minutesAgo: number
): PaymentEvent[] {
  const base = (
    id: number,
    type: string,
    result: string,
    offset: number,
    payload: PaymentEvent["payload"]
  ): PaymentEvent => ({
    id,
    gateway,
    event_id: `evt_${ref}_${id}`,
    event_type: type,
    signature_valid: true,
    result,
    ip: gateway === "cryptomus" ? "91.227.144.54" : "52.17.20.201",
    created_at: ago(Math.max(1, minutesAgo - offset)),
    payload,
  })
  const events = [
    base(1, "payment.created", "accepted", 0, {
      status: "check",
      reference: ref,
    }),
  ]
  if (status === "paid")
    events.push(
      base(2, "payment.paid", "credited", 8, {
        status: "paid",
        reference: ref,
        confirmations: 12,
      })
    )
  if (status === "underpaid")
    events.push(
      base(2, "payment.underpaid", "held for review", 12, {
        status: "paid_over",
        reference: ref,
        payer_amount: "92.40",
        is_final: true,
      })
    )
  if (status === "failed")
    events.push(
      base(2, "payment.failed", "ignored", 5, {
        status: "fail",
        reference: ref,
      })
    )
  if (status === "expired")
    events.push(
      base(2, "payment.expired", "closed", 60, {
        status: "cancel",
        reference: ref,
      })
    )
  if (status === "needs_review")
    events.push({
      ...base(2, "payment.paid", "signature mismatch", 6, {
        status: "paid",
        reference: ref,
      }),
      signature_valid: false,
    })
  return events
}

export const DEPOSITS: Deposit[] = DEPOSIT_SEEDS.map((seed, i) => {
  const [userId, gateway, status, requested, currency, network, minutesAgo] =
    seed
  const id = i + 1
  const ref = `${gateway === "cryptomus" ? "CMX" : "BCH"}-${88100 + id * 31}`
  const paid =
    status === "paid" || status === "needs_review" || status === "underpaid"
  const paidAmount =
    status === "underpaid" ? round2(requested * 0.924) : requested
  const fee =
    paid && status !== "needs_review" ? round2(paidAmount * 0.01) : null
  const credited =
    status === "paid"
      ? round2(paidAmount - (fee ?? 0))
      : status === "underpaid"
        ? round2(paidAmount - (fee ?? 0))
        : null
  return {
    id,
    uuid: fakeUuid(3, id),
    user_id: userId,
    gateway,
    status,
    requested_amount: requested,
    requested_currency: currency,
    paid_amount: paid ? paidAmount : null,
    paid_currency: paid ? (gateway === "cryptomus" ? "USDT" : "USD") : null,
    credited: status === "needs_review" ? null : credited,
    fee,
    network,
    address: network
      ? `T${(0x9f3a2c1b7d + id * 7919).toString(36).toUpperCase().padEnd(33, "X")}`
      : null,
    gateway_reference: ref,
    provider_status: GATEWAY_STATUS[status],
    ledger_reference:
      status === "paid" || status === "underpaid"
        ? `DEP-${fakeUuid(3, id).slice(0, 8)}`
        : null,
    fx_rate: gateway === "bachs" ? 1 : null,
    expires_at: ago(minutesAgo - 60),
    created_at: ago(minutesAgo),
    updated_at: ago(Math.max(1, minutesAgo - 10)),
    last_checked_at:
      status === "pending" || status === "needs_review" ? ago(3) : null,
    events: depositEvents(gateway, status, ref, minutesAgo),
  }
})

export const depositById = (id: number): Deposit | undefined =>
  DEPOSITS.find((d) => d.id === id)

/* --------------------------------- Ledger --------------------------------- */

export type LedgerType =
  | "deposit"
  | "purchase"
  | "refund"
  | "upgrade"
  | "bonus"
  | "referral"
  | "adjustment"
  | "opening_balance"
  | "fee"

export interface LedgerEntry {
  id: number
  user_id: number
  reference: string
  type: LedgerType
  amount: number
  balance_after: number
  description: string
  vertical: Vertical | null
  created_by: number | null
  created_at: string
}

type RawEntry = Omit<LedgerEntry, "id" | "balance_after">

const ADJUSTMENTS: RawEntry[] = [
  {
    user_id: 4,
    reference: "ADJ-0001",
    type: "adjustment",
    amount: 5,
    description: "Compensation for failed eSIM activation",
    vertical: null,
    created_by: 1,
    created_at: daysAgo(3),
  },
  {
    user_id: 3,
    reference: "BONUS-REF-9",
    type: "referral",
    amount: 2.5,
    description: "Referral reward: Daniel Mensah placed a qualifying order",
    vertical: null,
    created_by: null,
    created_at: daysAgo(18),
  },
  {
    user_id: 9,
    reference: "UPG-0007",
    type: "upgrade",
    amount: -10,
    description: "Tier upgrade to Reseller",
    vertical: null,
    created_by: null,
    created_at: daysAgo(80),
  },
]

function buildLedger(): LedgerEntry[] {
  const raw: RawEntry[] = []

  for (const user of USERS) {
    if (user.opening_balance > 0) {
      const legacy = user.legacy_source === "bitrahq"
      raw.push({
        user_id: user.id,
        reference: legacy
          ? `MIGRATION-${user.id + 4000}`
          : `DEP-INIT-${user.id}`,
        type: legacy ? "opening_balance" : "deposit",
        amount: user.opening_balance,
        description: legacy ? "Opening balance (migrated)" : "Initial funding",
        vertical: null,
        created_by: null,
        created_at: user.created_at,
      })
    }
  }

  for (const d of DEPOSITS) {
    if (d.credited !== null && d.status !== "needs_review") {
      raw.push({
        user_id: d.user_id,
        reference: d.ledger_reference ?? `DEP-${d.id}`,
        type: "deposit",
        amount: d.credited,
        description: `${d.gateway === "cryptomus" ? "Crypto" : "Card / bank"} deposit ${d.gateway_reference}`,
        vertical: null,
        created_by: null,
        created_at: d.updated_at,
      })
    }
  }

  for (const o of ORDERS) {
    raw.push({
      user_id: o.user_id,
      reference: `PUR-${o.uuid.slice(0, 8)}`,
      type: "purchase",
      amount: -o.total_price,
      description: o.description,
      vertical: o.vertical,
      created_by: null,
      created_at: o.created_at,
    })
    if (o.refunded !== null) {
      raw.push({
        user_id: o.user_id,
        reference: `REF-${o.uuid.slice(0, 8)}`,
        type: "refund",
        amount: o.refunded,
        description: `Refund: ${o.description}`,
        vertical: o.vertical,
        created_by: o.status === "refunded" ? 1 : null,
        created_at: o.refunded_at ?? o.events[o.events.length - 1].created_at,
      })
    }
  }

  raw.push(...ADJUSTMENTS)
  raw.sort((a, b) => a.created_at.localeCompare(b.created_at))

  const balances = new Map<number, number>()
  return raw.map((r, i) => {
    const next = round4((balances.get(r.user_id) ?? 0) + r.amount)
    balances.set(r.user_id, next)
    return { ...r, id: i + 1, balance_after: next }
  })
}

/** Oldest first. Use `ledgerForUser` for newest-first display. */
export const LEDGER: LedgerEntry[] = buildLedger()

export const ledgerForUser = (userId: number): LedgerEntry[] =>
  LEDGER.filter((e) => e.user_id === userId).sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  )

export const walletBalance = (userId: number): number =>
  round2(
    [...LEDGER].reverse().find((e) => e.user_id === userId)?.balance_after ?? 0
  )

export const depositsForUser = (userId: number): Deposit[] =>
  DEPOSITS.filter((d) => d.user_id === userId)

/* --------------------------------- FX rates -------------------------------- */

export interface FxRate {
  currency: string
  units_per_usd: number
  spread_pct: number
  updated_by: string
  updated_at: string
}

export const FX_RATES: FxRate[] = [
  {
    currency: "NGN",
    units_per_usd: 1612.4,
    spread_pct: 1.5,
    updated_by: "mubarak",
    updated_at: ago(180),
  },
  {
    currency: "GHS",
    units_per_usd: 15.2,
    spread_pct: 2,
    updated_by: "mubarak",
    updated_at: daysAgo(2),
  },
  {
    currency: "KES",
    units_per_usd: 129.1,
    spread_pct: 2,
    updated_by: "mubarak",
    updated_at: daysAgo(2),
  },
  {
    currency: "ZAR",
    units_per_usd: 18.45,
    spread_pct: 2.5,
    updated_by: "mubarak",
    updated_at: daysAgo(6),
  },
  {
    currency: "EUR",
    units_per_usd: 0.926,
    spread_pct: 1,
    updated_by: "mubarak",
    updated_at: daysAgo(9),
  },
  {
    currency: "GBP",
    units_per_usd: 0.79,
    spread_pct: 1,
    updated_by: "mubarak",
    updated_at: daysAgo(9),
  },
]

/* --------------------------------- Pricing --------------------------------- */

export type MarkupType = "percent" | "flat"
export interface Markup {
  type: MarkupType
  value: number
}

export const MARKUPS: Record<Vertical, Record<UserTier, Markup>> = {
  numbers: {
    end_user: { type: "percent", value: 35 },
    reseller: { type: "percent", value: 20 },
    api_user: { type: "percent", value: 15 },
  },
  boosting: {
    end_user: { type: "percent", value: 40 },
    reseller: { type: "percent", value: 25 },
    api_user: { type: "percent", value: 18 },
  },
  data: {
    end_user: { type: "percent", value: 12 },
    reseller: { type: "percent", value: 8 },
    api_user: { type: "percent", value: 6 },
  },
  esim: {
    end_user: { type: "percent", value: 28 },
    reseller: { type: "percent", value: 18 },
    api_user: { type: "percent", value: 12 },
  },
  logs: {
    end_user: { type: "percent", value: 30 },
    reseller: { type: "flat", value: 1.5 },
    api_user: { type: "percent", value: 15 },
  },
}

export const MIN_MARGIN = { pct: 5, flat: 0.01 }

export interface PriceOverride {
  id: number
  vertical: Vertical
  service_key: string
  service_label: string
  tier: UserTier | null
  markup_type: MarkupType
  markup_value: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export const PRICE_OVERRIDES: PriceOverride[] = [
  {
    id: 1,
    vertical: "boosting",
    service_key: "boosting:smmking:1021",
    service_label: "Instagram followers (refill 30d)",
    tier: null,
    markup_type: "percent",
    markup_value: 25,
    is_active: true,
    created_at: daysAgo(40),
    updated_at: daysAgo(2),
  },
  {
    id: 2,
    vertical: "boosting",
    service_key: "boosting:smmking:1215",
    service_label: "YouTube subscribers [Lifetime]",
    tier: null,
    markup_type: "percent",
    markup_value: 40,
    is_active: true,
    created_at: daysAgo(33),
    updated_at: daysAgo(33),
  },
  {
    id: 3,
    vertical: "esim",
    service_key: "esim:textplug:EU-5GB-30",
    service_label: "eSIM Europe 5GB / 30 days",
    tier: null,
    markup_type: "percent",
    markup_value: 30,
    is_active: true,
    created_at: daysAgo(21),
    updated_at: daysAgo(1),
  },
  {
    id: 4,
    vertical: "logs",
    service_key: "logs:accszone:FB-2019-A",
    service_label: "Aged Facebook account (2019)",
    tier: null,
    markup_type: "percent",
    markup_value: 30,
    is_active: true,
    created_at: daysAgo(18),
    updated_at: daysAgo(18),
  },
  {
    id: 5,
    vertical: "numbers",
    service_key: "numbers:daisysms:tg",
    service_label: "Telegram verification (any country)",
    tier: "reseller",
    markup_type: "flat",
    markup_value: 0.25,
    is_active: true,
    created_at: daysAgo(12),
    updated_at: daysAgo(12),
  },
  {
    id: 6,
    vertical: "data",
    service_key: "data:vicom:MTN-1GB",
    service_label: "MTN 1GB SME 30 days",
    tier: "api_user",
    markup_type: "percent",
    markup_value: 4,
    is_active: false,
    created_at: daysAgo(55),
    updated_at: daysAgo(9),
  },
]
