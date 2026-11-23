import { ago, daysAgo, type Vertical } from "@/data/common"

/* Providers, suppliers and catalogues (mirrors the backend's Provider, SmmPanel, Data*, Esim and Account resources). */

export interface Provider {
  id: number
  vertical: Vertical
  /** Real supplier, visible to admins only. Customers see `label`. */
  slug: string
  /** Customer-facing label, e.g. "Server 2". */
  label: string
  adapter: string
  is_enabled: boolean
  display_order: number
  /** Last known supplier balance, when the supplier exposes one. */
  balance: { amount: number; currency: string; checked_at: string } | null
  meta: Record<string, string | number | boolean>
  updated_at: string
}

export const PROVIDERS: Provider[] = [
  {
    id: 1,
    vertical: "numbers",
    slug: "daisysms",
    label: "Server 1",
    adapter: "DaisySmsAdapter",
    is_enabled: true,
    display_order: 1,
    balance: { amount: 142.8, currency: "USD", checked_at: ago(12) },
    meta: { rental_days: 30, option_surcharge_pct: 10 },
    updated_at: daysAgo(4),
  },
  {
    id: 2,
    vertical: "numbers",
    slug: "fivesim",
    label: "Server 2",
    adapter: "FiveSimAdapter",
    is_enabled: true,
    display_order: 2,
    balance: { amount: 63.2, currency: "USD", checked_at: ago(12) },
    meta: { currency: "USD" },
    updated_at: daysAgo(9),
  },
  {
    id: 3,
    vertical: "numbers",
    slug: "pvadeals",
    label: "Server 3",
    adapter: "PvaDealsAdapter",
    is_enabled: true,
    display_order: 3,
    balance: { amount: 88.0, currency: "USD", checked_at: ago(12) },
    meta: { allowed_countries: "US,GB,CA" },
    updated_at: daysAgo(14),
  },
  {
    id: 4,
    vertical: "numbers",
    slug: "textverified",
    label: "Server 4",
    adapter: "TextVerifiedAdapter",
    is_enabled: false,
    display_order: 4,
    balance: null,
    meta: {},
    updated_at: daysAgo(30),
  },
  {
    id: 5,
    vertical: "boosting",
    slug: "smmking",
    label: "Server 1",
    adapter: "SmmPanelAdapter",
    is_enabled: true,
    display_order: 1,
    balance: { amount: 312.45, currency: "USD", checked_at: ago(25) },
    meta: {},
    updated_at: daysAgo(2),
  },
  {
    id: 6,
    vertical: "boosting",
    slug: "boostlab",
    label: "Server 2",
    adapter: "SmmPanelAdapter",
    is_enabled: true,
    display_order: 2,
    balance: { amount: 74.1, currency: "USD", checked_at: ago(25) },
    meta: {},
    updated_at: daysAgo(6),
  },
  {
    id: 7,
    vertical: "boosting",
    slug: "peakfollow",
    label: "Server 3",
    adapter: "SmmPanelAdapter",
    is_enabled: false,
    display_order: 3,
    balance: null,
    meta: {},
    updated_at: daysAgo(21),
  },
  {
    id: 8,
    vertical: "data",
    slug: "vicom",
    label: "Server 1",
    adapter: "VicomAdapter",
    is_enabled: true,
    display_order: 1,
    balance: { amount: 412_500, currency: "NGN", checked_at: ago(40) },
    meta: { plan_types: "SME,GIFTING,CORPORATE" },
    updated_at: daysAgo(3),
  },
  {
    id: 9,
    vertical: "data",
    slug: "msorg",
    label: "Server 2",
    adapter: "MsorgAdapter",
    is_enabled: true,
    display_order: 2,
    balance: { amount: 98_200, currency: "NGN", checked_at: ago(40) },
    meta: {},
    updated_at: daysAgo(8),
  },
  {
    id: 10,
    vertical: "data",
    slug: "topupmate",
    label: "Server 3",
    adapter: "TopupmateAdapter",
    is_enabled: false,
    display_order: 3,
    balance: null,
    meta: {},
    updated_at: daysAgo(18),
  },
  {
    id: 11,
    vertical: "esim",
    slug: "textplug",
    label: "Server 1",
    adapter: "TextPlugEsimAdapter",
    is_enabled: true,
    display_order: 1,
    balance: { amount: 41.7, currency: "USD", checked_at: ago(5) },
    meta: { currency: "USD" },
    updated_at: daysAgo(1),
  },
  {
    id: 12,
    vertical: "logs",
    slug: "accszone",
    label: "Supplier A",
    adapter: "AccsZoneAdapter",
    is_enabled: true,
    display_order: 1,
    balance: { amount: 205.9, currency: "USD", checked_at: ago(18) },
    meta: {},
    updated_at: daysAgo(5),
  },
  {
    id: 13,
    vertical: "logs",
    slug: "acctbank",
    label: "Supplier B",
    adapter: "AcctBankAdapter",
    is_enabled: true,
    display_order: 2,
    balance: { amount: 36.0, currency: "USD", checked_at: ago(18) },
    meta: { timezone: "Africa/Lagos" },
    updated_at: daysAgo(7),
  },
  {
    id: 14,
    vertical: "logs",
    slug: "bulkacc",
    label: "Supplier C",
    adapter: "BulkAccAdapter",
    is_enabled: true,
    display_order: 3,
    balance: { amount: 120.0, currency: "USD", checked_at: ago(18) },
    meta: {},
    updated_at: daysAgo(11),
  },
]

export const providerById = (id: number): Provider | undefined =>
  PROVIDERS.find((p) => p.id === id)
