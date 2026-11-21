import { ago, type Vertical } from "@/data/common"
import { ORDERS } from "@/data/orders"

/** 30 days of revenue, deterministic so the chart is stable between renders. */
export const REVENUE_30D: { date: string; revenue: number; orders: number }[] =
  (() => {
    const out: { date: string; revenue: number; orders: number }[] = []
    const start = new Date("2026-10-23T00:00:00Z")
    for (let i = 0; i < 30; i++) {
      const d = new Date(start)
      d.setUTCDate(start.getUTCDate() + i)
      const wave = Math.sin(i / 3.1) * 140 + Math.cos(i / 1.7) * 55
      const trend = i * 9
      const revenue = Math.round(980 + wave + trend)
      out.push({
        date: d.toISOString(),
        revenue,
        orders: Math.round(revenue / 9.4),
      })
    }
    return out
  })()

export const REVENUE_BY_SERVICE: { key: Vertical; value: number }[] = [
  { key: "numbers", value: 9420 },
  { key: "esim", value: 7310 },
  { key: "boosting", value: 6180 },
  { key: "logs", value: 4260 },
  { key: "data", value: 3050 },
]

export interface ActivityItem {
  id: string
  text: string
  time: string
  tone: "success" | "info" | "warning" | "danger"
  to?: string
}

export const ACTIVITY: ActivityItem[] = [
  {
    id: "a1",
    text: "Order delivered to Amara Okafor (US number · Telegram)",
    time: "2m ago",
    tone: "success",
    to: `/orders/${ORDERS[0].uuid}`,
  },
  {
    id: "a2",
    text: "Markup override for eSIM Europe 5GB changed from 25% to 30%",
    time: "38m ago",
    tone: "info",
    to: "/pricing/overrides",
  },
  {
    id: "a3",
    text: "User Ngozi Anya suspended (chargeback dispute)",
    time: "2h ago",
    tone: "danger",
    to: "/users/8",
  },
  {
    id: "a4",
    text: "FX rate updated: 1 USD = 1,612.40 NGN",
    time: "3h ago",
    tone: "warning",
    to: "/pricing/fx-rates",
  },
  {
    id: "a5",
    text: "Reseller tier granted to Ibrahim Musa",
    time: "5h ago",
    tone: "success",
    to: "/users/9",
  },
]

export interface StaffNotification {
  id: string
  title: string
  body: string
  time: string
  created_at: string
  unread: boolean
  tone: "info" | "success" | "warning" | "danger"
  /** Backend NotificationEvent this maps to. */
  event: string
  to?: string
}

export const NOTIFICATIONS: StaffNotification[] = [
  {
    id: "n1",
    title: "Supplier balance low",
    body: "Supplier B (Acctbank) balance is $36.00, under the $50 alert level. Top up to avoid failed logs orders.",
    time: "4m ago",
    created_at: ago(4),
    unread: true,
    tone: "warning",
    event: "supplier_balance_low",
    to: "/accounts/listings",
  },
  {
    id: "n2",
    title: "Order needs review",
    body: "eSIM Asia 5GB for Samuel Osei is stuck. The supplier status is unknown after 12 checks.",
    time: "22m ago",
    created_at: ago(22),
    unread: true,
    tone: "danger",
    event: "order_needs_review",
    to: `/orders/${ORDERS[18].uuid}`,
  },
  {
    id: "n3",
    title: "New support ticket",
    body: "Daniel Mensah opened “eSIM not activating”.",
    time: "1h ago",
    created_at: ago(60),
    unread: true,
    tone: "info",
    event: "ticket_reply",
    to: "/support",
  },
  {
    id: "n4",
    title: "Deposit confirmed",
    body: "USDT deposit of $250.00 credited to Amara Okafor.",
    time: "1h ago",
    created_at: ago(70),
    unread: false,
    tone: "success",
    event: "deposit_credited",
    to: "/deposits/1",
  },
  {
    id: "n5",
    title: "Deposit needs review",
    body: "A Bachs webhook for Samuel Osei failed signature verification.",
    time: "3h ago",
    created_at: ago(180),
    unread: false,
    tone: "warning",
    event: "order_needs_review",
    to: "/deposits/7",
  },
  {
    id: "n6",
    title: "Order failed",
    body: "UK number · WhatsApp failed at the supplier and was refunded.",
    time: "14h ago",
    created_at: ago(820),
    unread: false,
    tone: "danger",
    event: "order_failed",
    to: `/orders/${ORDERS[5].uuid}`,
  },
]
