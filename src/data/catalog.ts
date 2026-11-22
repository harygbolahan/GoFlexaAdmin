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

/* ------------------------------ Logs & accounts ---------------------------- */

export interface AccountCategory {
  id: number
  name: string
  slug: string
  icon: string | null
  display_order: number
  is_active: boolean
  listings: number
}

export const ACCOUNT_CATEGORIES: AccountCategory[] = [
  {
    id: 1,
    name: "Facebook",
    slug: "facebook",
    icon: "facebook",
    display_order: 1,
    is_active: true,
    listings: 4,
  },
  {
    id: 2,
    name: "Instagram",
    slug: "instagram",
    icon: "instagram",
    display_order: 2,
    is_active: true,
    listings: 3,
  },
  {
    id: 3,
    name: "X / Twitter",
    slug: "x-twitter",
    icon: "twitter",
    display_order: 3,
    is_active: true,
    listings: 2,
  },
  {
    id: 4,
    name: "Gmail & Google",
    slug: "gmail-google",
    icon: "mail",
    display_order: 4,
    is_active: true,
    listings: 2,
  },
  {
    id: 5,
    name: "TikTok",
    slug: "tiktok",
    icon: "music",
    display_order: 5,
    is_active: true,
    listings: 1,
  },
  {
    id: 6,
    name: "VPN & software",
    slug: "vpn-software",
    icon: "shield",
    display_order: 6,
    is_active: false,
    listings: 0,
  },
]

export interface SupplierCategory {
  id: number
  provider_id: number
  supplier_name: string
  /** The category it maps to, or null while unmapped. */
  account_category_id: number | null
  listings: number
}

export const SUPPLIER_CATEGORIES: SupplierCategory[] = [
  {
    id: 1,
    provider_id: 12,
    supplier_name: "Facebook Accounts",
    account_category_id: 1,
    listings: 3,
  },
  {
    id: 2,
    provider_id: 12,
    supplier_name: "Instagram Accounts (Aged)",
    account_category_id: 2,
    listings: 2,
  },
  {
    id: 3,
    provider_id: 13,
    supplier_name: "Twitter",
    account_category_id: 3,
    listings: 2,
  },
  {
    id: 4,
    provider_id: 13,
    supplier_name: "Google / Gmail PVA",
    account_category_id: 4,
    listings: 1,
  },
  {
    id: 5,
    provider_id: 14,
    supplier_name: "FB - Verified BM",
    account_category_id: 1,
    listings: 1,
  },
  {
    id: 6,
    provider_id: 14,
    supplier_name: "TikTok Logs",
    account_category_id: 5,
    listings: 1,
  },
  {
    id: 7,
    provider_id: 14,
    supplier_name: "Reddit Aged",
    account_category_id: null,
    listings: 2,
  },
  {
    id: 8,
    provider_id: 12,
    supplier_name: "VPN Premium Logins",
    account_category_id: null,
    listings: 1,
  },
]

export interface AccountListing {
  id: number
  provider_id: number
  supplier_listing_id: string
  title: string
  display_title: string | null
  supplier_category_id: number
  account_category_id: number | null
  cost_usd: number
  stock: number
  min_qty: number
  is_instant: boolean
  warranty_hours: number
  hidden: boolean
  is_active: boolean
  required_fields: string[]
  override: string | null
  synced_at: string
}

const listing = (
  id: number,
  provider_id: number,
  supplier_listing_id: string,
  title: string,
  supplier_category_id: number,
  account_category_id: number | null,
  cost_usd: number,
  stock: number,
  warranty_hours: number,
  extra: Partial<AccountListing> = {}
): AccountListing => ({
  id,
  provider_id,
  supplier_listing_id,
  title,
  display_title: null,
  supplier_category_id,
  account_category_id,
  cost_usd,
  stock,
  min_qty: 1,
  is_instant: true,
  warranty_hours,
  hidden: false,
  is_active: true,
  required_fields: [],
  override: null,
  synced_at: ago(180),
  ...extra,
})

export const ACCOUNT_LISTINGS: AccountListing[] = [
  listing(
    1,
    12,
    "FB-2019-A",
    "Aged Facebook account (2019), email verified",
    1,
    1,
    6.2,
    148,
    48,
    { display_title: "Aged Facebook account (2019)", override: "+30%" }
  ),
  listing(
    2,
    12,
    "FB-2021-B",
    "Facebook account 2021, 2FA enabled",
    1,
    1,
    3.4,
    612,
    24
  ),
  listing(3, 12, "FB-WARM", "Warmed Facebook ads account", 1, 1, 18.5, 9, 72, {
    is_instant: false,
    required_fields: ["Business name", "Country"],
  }),
  listing(
    4,
    12,
    "IG-5K",
    "Instagram account, 5k followers",
    2,
    2,
    12.0,
    21,
    72
  ),
  listing(5, 12, "IG-AGED", "Aged Instagram account (2018)", 2, 2, 7.8, 0, 48, {
    is_active: false,
  }),
  listing(
    6,
    13,
    "TW-1K",
    "X / Twitter account, 1k followers",
    3,
    3,
    8.4,
    77,
    24
  ),
  listing(
    7,
    13,
    "TW-FRESH",
    "X / Twitter fresh phone-verified",
    3,
    3,
    1.9,
    1200,
    12
  ),
  listing(8, 13, "GM-PVA10", "Gmail PVA bundle x10", 4, 4, 5.0, 340, 24, {
    min_qty: 1,
  }),
  listing(9, 14, "BM-VER", "Verified Business Manager", 5, 1, 45.0, 4, 168, {
    is_instant: false,
    hidden: true,
    required_fields: ["Email"],
  }),
  listing(
    10,
    14,
    "TT-10K",
    "TikTok account, 10k followers",
    6,
    5,
    15.5,
    12,
    48
  ),
  listing(
    11,
    14,
    "RD-AGED",
    "Reddit aged account (1yr+)",
    7,
    null,
    3.1,
    90,
    24,
    { hidden: true }
  ),
  listing(
    12,
    12,
    "VPN-3M",
    "Premium VPN login (3 months)",
    8,
    null,
    2.2,
    55,
    24,
    { hidden: true }
  ),
]

export const supplierCategoryById = (id: number) =>
  SUPPLIER_CATEGORIES.find((c) => c.id === id)
export const categoryById = (id: number | null) =>
  id === null ? undefined : ACCOUNT_CATEGORIES.find((c) => c.id === id)
