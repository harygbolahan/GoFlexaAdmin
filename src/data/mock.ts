/* Sample data for the admin demo page. Replace with API calls to GoFlexaBackend. */

export type OrderStatus =
  "completed" | "processing" | "pending" | "failed" | "refunded"
export type ServiceKey = "numbers" | "esim" | "boosting" | "data" | "logs"

export const SERVICES: { key: ServiceKey; label: string }[] = [
  { key: "numbers", label: "Foreign numbers" },
  { key: "esim", label: "eSIM" },
  { key: "boosting", label: "Boosting" },
  { key: "data", label: "Data" },
  { key: "logs", label: "Logs & accounts" },
]

export const serviceLabel = (key: ServiceKey) =>
  SERVICES.find((s) => s.key === key)?.label ?? key

export interface Order {
  id: string
  customer: string
  email: string
  service: ServiceKey
  item: string
  amount: number
  status: OrderStatus
  createdAt: string
}

export const ORDERS: Order[] = [
  {
    id: "GF-10492",
    customer: "Amara Okafor",
    email: "amara@mail.com",
    service: "numbers",
    item: "US number, Telegram verification",
    amount: 1.85,
    status: "completed",
    createdAt: "2026-11-21T09:42:00Z",
  },
  {
    id: "GF-10491",
    customer: "Daniel Mensah",
    email: "dmensah@mail.com",
    service: "esim",
    item: "eSIM Europe 5GB / 30 days",
    amount: 14.5,
    status: "processing",
    createdAt: "2026-11-21T09:18:00Z",
  },
  {
    id: "GF-10490",
    customer: "Fatima Bello",
    email: "fatima.b@mail.com",
    service: "boosting",
    item: "Instagram followers x1,000",
    amount: 6.2,
    status: "completed",
    createdAt: "2026-11-21T08:55:00Z",
  },
  {
    id: "GF-10489",
    customer: "Chidi Eze",
    email: "chidi@mail.com",
    service: "logs",
    item: "Aged Facebook account (2019)",
    amount: 9.0,
    status: "pending",
    createdAt: "2026-11-21T08:31:00Z",
  },
  {
    id: "GF-10488",
    customer: "Zainab Yusuf",
    email: "zainab@mail.com",
    service: "data",
    item: "Data bundle 10GB",
    amount: 4.75,
    status: "completed",
    createdAt: "2026-11-21T07:58:00Z",
  },
  {
    id: "GF-10487",
    customer: "Tunde Adebayo",
    email: "tunde.a@mail.com",
    service: "numbers",
    item: "UK number, WhatsApp",
    amount: 2.4,
    status: "failed",
    createdAt: "2026-11-20T22:14:00Z",
  },
  {
    id: "GF-10486",
    customer: "Grace Nwosu",
    email: "grace@mail.com",
    service: "boosting",
    item: "TikTok likes x5,000",
    amount: 8.9,
    status: "completed",
    createdAt: "2026-11-20T21:40:00Z",
  },
  {
    id: "GF-10485",
    customer: "Samuel Osei",
    email: "samuel@mail.com",
    service: "esim",
    item: "eSIM USA 10GB / 30 days",
    amount: 22.0,
    status: "completed",
    createdAt: "2026-11-20T20:02:00Z",
  },
  {
    id: "GF-10484",
    customer: "Ngozi Anya",
    email: "ngozi@mail.com",
    service: "logs",
    item: "Twitter/X account, 1k followers",
    amount: 12.5,
    status: "refunded",
    createdAt: "2026-11-20T18:27:00Z",
  },
  {
    id: "GF-10483",
    customer: "Ibrahim Musa",
    email: "ibrahim@mail.com",
    service: "data",
    item: "Data bundle 3GB",
    amount: 1.6,
    status: "completed",
    createdAt: "2026-11-20T17:11:00Z",
  },
  {
    id: "GF-10482",
    customer: "Blessing Udo",
    email: "blessing@mail.com",
    service: "numbers",
    item: "CA number, Google verification",
    amount: 1.2,
    status: "completed",
    createdAt: "2026-11-20T15:46:00Z",
  },
  {
    id: "GF-10481",
    customer: "Kwame Asante",
    email: "kwame@mail.com",
    service: "boosting",
    item: "YouTube views x10,000",
    amount: 15.0,
    status: "processing",
    createdAt: "2026-11-20T14:09:00Z",
  },
  {
    id: "GF-10480",
    customer: "Halima Sani",
    email: "halima@mail.com",
    service: "esim",
    item: "eSIM Global 3GB / 15 days",
    amount: 11.0,
    status: "completed",
    createdAt: "2026-11-20T12:33:00Z",
  },
  {
    id: "GF-10479",
    customer: "Emeka Obi",
    email: "emeka@mail.com",
    service: "logs",
    item: "Gmail PVA bundle x10",
    amount: 7.5,
    status: "pending",
    createdAt: "2026-11-20T11:20:00Z",
  },
  {
    id: "GF-10478",
    customer: "Aisha Lawal",
    email: "aisha@mail.com",
    service: "numbers",
    item: "DE number, Binance",
    amount: 2.9,
    status: "failed",
    createdAt: "2026-11-20T10:05:00Z",
  },
  {
    id: "GF-10477",
    customer: "Segun Bakare",
    email: "segun@mail.com",
    service: "data",
    item: "Data bundle 20GB",
    amount: 8.4,
    status: "completed",
    createdAt: "2026-11-20T09:41:00Z",
  },
  {
    id: "GF-10476",
    customer: "Linda Mwangi",
    email: "linda@mail.com",
    service: "boosting",
    item: "Telegram members x2,000",
    amount: 5.6,
    status: "completed",
    createdAt: "2026-11-19T23:18:00Z",
  },
  {
    id: "GF-10475",
    customer: "Peter Okoro",
    email: "peter@mail.com",
    service: "numbers",
    item: "US number, Discord",
    amount: 1.1,
    status: "completed",
    createdAt: "2026-11-19T21:52:00Z",
  },
  {
    id: "GF-10474",
    customer: "Sandra Ofori",
    email: "sandra@mail.com",
    service: "esim",
    item: "eSIM Asia 5GB / 30 days",
    amount: 16.5,
    status: "processing",
    createdAt: "2026-11-19T20:30:00Z",
  },
  {
    id: "GF-10473",
    customer: "Victor Eze",
    email: "victor@mail.com",
    service: "logs",
    item: "Instagram account, 5k followers",
    amount: 18.0,
    status: "completed",
    createdAt: "2026-11-19T18:44:00Z",
  },
]

export type UserTier = "Starter" | "Pro" | "Reseller"
export type UserStatus = "active" | "suspended" | "pending"

export interface AdminUser {
  id: string
  name: string
  email: string
  tier: UserTier
  balance: number
  orders: number
  status: UserStatus
  joined: string
}

export const USERS: AdminUser[] = [
  {
    id: "u1",
    name: "Amara Okafor",
    email: "amara@mail.com",
    tier: "Reseller",
    balance: 248.4,
    orders: 312,
    status: "active",
    joined: "2026-03-14",
  },
  {
    id: "u2",
    name: "Daniel Mensah",
    email: "dmensah@mail.com",
    tier: "Pro",
    balance: 62.15,
    orders: 98,
    status: "active",
    joined: "2026-05-02",
  },
  {
    id: "u3",
    name: "Fatima Bello",
    email: "fatima.b@mail.com",
    tier: "Pro",
    balance: 17.9,
    orders: 64,
    status: "active",
    joined: "2026-06-21",
  },
  {
    id: "u4",
    name: "Chidi Eze",
    email: "chidi@mail.com",
    tier: "Starter",
    balance: 0,
    orders: 3,
    status: "pending",
    joined: "2026-11-19",
  },
  {
    id: "u5",
    name: "Tunde Adebayo",
    email: "tunde.a@mail.com",
    tier: "Starter",
    balance: 4.2,
    orders: 11,
    status: "active",
    joined: "2026-09-08",
  },
  {
    id: "u6",
    name: "Ngozi Anya",
    email: "ngozi@mail.com",
    tier: "Pro",
    balance: 88.0,
    orders: 147,
    status: "suspended",
    joined: "2026-04-17",
  },
  {
    id: "u7",
    name: "Ibrahim Musa",
    email: "ibrahim@mail.com",
    tier: "Reseller",
    balance: 514.75,
    orders: 689,
    status: "active",
    joined: "2026-02-03",
  },
  {
    id: "u8",
    name: "Grace Nwosu",
    email: "grace@mail.com",
    tier: "Starter",
    balance: 9.35,
    orders: 27,
    status: "active",
    joined: "2026-08-30",
  },
]

export interface ServicePricing {
  key: ServiceKey
  enabled: boolean
  markup: number
}

export const DEFAULT_PRICING: ServicePricing[] = [
  { key: "numbers", enabled: true, markup: 35 },
  { key: "esim", enabled: true, markup: 28 },
  { key: "boosting", enabled: true, markup: 40 },
  { key: "data", enabled: true, markup: 12 },
  { key: "logs", enabled: false, markup: 30 },
]

export interface Notification {
  id: string
  title: string
  body: string
  time: string
  unread: boolean
  tone: "info" | "success" | "warning" | "danger"
}

export const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    title: "Supplier balance low",
    body: "TextPlug balance is below $50. Top up to avoid failed eSIM orders.",
    time: "4m ago",
    unread: true,
    tone: "warning",
  },
  {
    id: "n2",
    title: "New support ticket",
    body: "Daniel Mensah opened #T-2291: eSIM not activating.",
    time: "22m ago",
    unread: true,
    tone: "info",
  },
  {
    id: "n3",
    title: "Deposit confirmed",
    body: "USDT deposit of $250.00 credited to Amara Okafor.",
    time: "1h ago",
    unread: true,
    tone: "success",
  },
  {
    id: "n4",
    title: "3 failed orders",
    body: "Foreign number orders failed in the last hour (supplier timeout).",
    time: "3h ago",
    unread: false,
    tone: "danger",
  },
]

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

export const REVENUE_BY_SERVICE: { key: ServiceKey; value: number }[] = [
  { key: "numbers", value: 9420 },
  { key: "esim", value: 7310 },
  { key: "boosting", value: 6180 },
  { key: "logs", value: 4260 },
  { key: "data", value: 3050 },
]

export const ACTIVITY: {
  id: string
  text: string
  time: string
  tone: "success" | "info" | "warning" | "danger"
}[] = [
  {
    id: "a1",
    text: "Order GF-10492 delivered to Amara Okafor",
    time: "2m ago",
    tone: "success",
  },
  {
    id: "a2",
    text: "Markup for eSIM changed from 25% to 28% by you",
    time: "38m ago",
    tone: "info",
  },
  {
    id: "a3",
    text: "User Ngozi Anya suspended (chargeback dispute)",
    time: "2h ago",
    tone: "danger",
  },
  {
    id: "a4",
    text: "FX rate refreshed: 1 USD = 1,612.40 NGN",
    time: "3h ago",
    tone: "warning",
  },
  {
    id: "a5",
    text: "Reseller tier granted to Ibrahim Musa",
    time: "5h ago",
    tone: "success",
  },
]
