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

/* -------------------------------- Boosting -------------------------------- */

export interface SmmPanel {
  id: number
  provider_id: number
  slug: string
  name: string
  api_url: string
  api_key_set: boolean
  api_key_hint: string | null
  currency: string
  label: string
  is_enabled: boolean
  display_order: number
  services: { total: number; sellable: number }
  catalog_synced_at: string | null
  statuses_synced_at: string | null
  created_at: string
}

export const SMM_PANELS: SmmPanel[] = [
  {
    id: 1,
    provider_id: 5,
    slug: "smmking",
    name: "SMMKing",
    api_url: "https://smmking.example/api/v2",
    api_key_set: true,
    api_key_hint: "••••••a91f",
    currency: "USD",
    label: "Server 1",
    is_enabled: true,
    display_order: 1,
    services: { total: 412, sellable: 366 },
    catalog_synced_at: ago(340),
    statuses_synced_at: ago(4),
    created_at: daysAgo(120),
  },
  {
    id: 2,
    provider_id: 6,
    slug: "boostlab",
    name: "BoostLab",
    api_url: "https://boostlab.example/api/v2",
    api_key_set: true,
    api_key_hint: "••••••7c20",
    currency: "USD",
    label: "Server 2",
    is_enabled: true,
    display_order: 2,
    services: { total: 188, sellable: 150 },
    catalog_synced_at: ago(500),
    statuses_synced_at: ago(4),
    created_at: daysAgo(80),
  },
  {
    id: 3,
    provider_id: 7,
    slug: "peakfollow",
    name: "PeakFollow",
    api_url: "https://peakfollow.example/api/v2",
    api_key_set: false,
    api_key_hint: null,
    currency: "USD",
    label: "Server 3",
    is_enabled: false,
    display_order: 3,
    services: { total: 0, sellable: 0 },
    catalog_synced_at: null,
    statuses_synced_at: null,
    created_at: daysAgo(21),
  },
]

export interface SmmService {
  id: number
  panel_id: number
  panel_service_id: string
  name: string
  display_name: string | null
  category: string
  display_category: string | null
  panel_type: string
  order_type: string | null
  rate_per_1000_usd: number
  min: number
  max: number
  refill: boolean
  cancel: boolean
  hidden: boolean
  is_active: boolean
  /** Active per-service markup override, if one exists. */
  override: string | null
  synced_at: string
}

const svc = (
  id: number,
  panel_id: number,
  panel_service_id: string,
  name: string,
  category: string,
  panel_type: string,
  order_type: string | null,
  rate: number,
  min: number,
  max: number,
  extra: Partial<SmmService> = {}
): SmmService => ({
  id,
  panel_id,
  panel_service_id,
  name,
  display_name: null,
  category,
  display_category: null,
  panel_type,
  order_type,
  rate_per_1000_usd: rate,
  min,
  max,
  refill: false,
  cancel: false,
  hidden: false,
  is_active: true,
  override: null,
  synced_at: ago(340),
  ...extra,
})

export const SMM_SERVICES: SmmService[] = [
  svc(
    1,
    1,
    "1021",
    "Instagram Followers [Real, 30D Refill]",
    "Instagram",
    "Default",
    "default",
    2.4,
    100,
    100000,
    {
      display_name: "Instagram followers (refill 30d)",
      refill: true,
      override: "+25%",
    }
  ),
  svc(
    2,
    1,
    "1022",
    "Instagram Followers [Fast, No Refill]",
    "Instagram",
    "Default",
    "default",
    1.1,
    100,
    50000,
    { cancel: true }
  ),
  svc(
    3,
    1,
    "1040",
    "Instagram Likes [Real]",
    "Instagram",
    "Default",
    "default",
    0.6,
    50,
    200000
  ),
  svc(
    4,
    1,
    "1055",
    "Instagram Custom Comments",
    "Instagram",
    "Custom Comments",
    "custom_comments",
    14.5,
    10,
    1000,
    {
      display_category: "Instagram comments",
    }
  ),
  svc(
    5,
    1,
    "1100",
    "TikTok Likes [Instant]",
    "TikTok",
    "Default",
    "default",
    1.8,
    100,
    100000
  ),
  svc(
    6,
    1,
    "1120",
    "TikTok Views [Max 10M]",
    "TikTok",
    "Default",
    "default",
    0.08,
    500,
    10000000,
    { hidden: true }
  ),
  svc(
    7,
    1,
    "1200",
    "YouTube Views [Retention 60%]",
    "YouTube",
    "Default",
    "default",
    3.2,
    500,
    1000000,
    { refill: true }
  ),
  svc(
    8,
    1,
    "1215",
    "YouTube Subscribers [Lifetime]",
    "YouTube",
    "Default",
    "default",
    28,
    50,
    20000,
    { refill: true, override: "+40%" }
  ),
  svc(
    9,
    2,
    "301",
    "Telegram Members [Channel]",
    "Telegram",
    "Default",
    "default",
    2.9,
    100,
    50000
  ),
  svc(
    10,
    2,
    "302",
    "Telegram Post Views",
    "Telegram",
    "Default",
    "default",
    0.12,
    100,
    500000
  ),
  svc(
    11,
    2,
    "340",
    "Telegram Premium Members",
    "Telegram",
    "Default",
    "default",
    14,
    50,
    5000,
    { is_active: false }
  ),
  svc(
    12,
    2,
    "410",
    "X Followers [Real]",
    "X / Twitter",
    "Default",
    "default",
    9.5,
    50,
    50000,
    { refill: true }
  ),
  svc(
    13,
    2,
    "411",
    "X Mentions [Custom List]",
    "X / Twitter",
    "Mentions",
    "mentions",
    6,
    100,
    20000
  ),
  svc(
    14,
    2,
    "500",
    "Facebook Page Likes",
    "Facebook",
    "Default",
    "default",
    3.6,
    100,
    100000
  ),
  svc(
    15,
    2,
    "510",
    "Spotify Plays [Premium]",
    "Spotify",
    "Package",
    null,
    1.4,
    1000,
    1000000
  ),
  svc(
    16,
    2,
    "520",
    "Instagram Auto Likes (Subscription)",
    "Instagram",
    "Subscriptions",
    "subscriptions",
    0.9,
    50,
    5000
  ),
]

/* ---------------------------------- Data ---------------------------------- */

export interface DataNetwork {
  id: number
  name: string
  code: "mtn" | "airtel" | "glo" | "9mobile"
  prefixes: string[]
  is_active: boolean
  display_order: number
}

export const DATA_NETWORKS: DataNetwork[] = [
  {
    id: 1,
    name: "MTN",
    code: "mtn",
    prefixes: [
      "0803",
      "0806",
      "0703",
      "0706",
      "0813",
      "0816",
      "0810",
      "0814",
      "0903",
      "0906",
    ],
    is_active: true,
    display_order: 1,
  },
  {
    id: 2,
    name: "Airtel",
    code: "airtel",
    prefixes: ["0802", "0808", "0708", "0812", "0701", "0902", "0907"],
    is_active: true,
    display_order: 2,
  },
  {
    id: 3,
    name: "Glo",
    code: "glo",
    prefixes: ["0805", "0807", "0705", "0815", "0811", "0905"],
    is_active: true,
    display_order: 3,
  },
  {
    id: 4,
    name: "9mobile",
    code: "9mobile",
    prefixes: ["0809", "0818", "0817", "0909", "0908"],
    is_active: false,
    display_order: 4,
  },
]

export interface DataMapping {
  id: number
  network_id: number
  provider_id: number
  provider_network_id: string
}

export const DATA_MAPPINGS: DataMapping[] = [
  { id: 1, network_id: 1, provider_id: 8, provider_network_id: "1" },
  { id: 2, network_id: 2, provider_id: 8, provider_network_id: "2" },
  { id: 3, network_id: 3, provider_id: 8, provider_network_id: "3" },
  { id: 4, network_id: 1, provider_id: 9, provider_network_id: "MTN" },
  { id: 5, network_id: 2, provider_id: 9, provider_network_id: "AIRTEL" },
  { id: 6, network_id: 3, provider_id: 9, provider_network_id: "GLO" },
  { id: 7, network_id: 4, provider_id: 9, provider_network_id: "9MOBILE" },
]

export interface DataPlan {
  id: number
  network_id: number
  provider_id: number
  provider_plan_id: string
  name: string
  display_name: string | null
  plan_type: string | null
  size_mb: number | null
  validity_days: number | null
  cost_ngn: number
  is_active: boolean
  source: "sync" | "manual"
  display_order: number
  synced_at: string | null
}

const plan = (
  id: number,
  network_id: number,
  provider_id: number,
  provider_plan_id: string,
  name: string,
  plan_type: string,
  size_mb: number,
  validity_days: number,
  cost_ngn: number,
  extra: Partial<DataPlan> = {}
): DataPlan => ({
  id,
  network_id,
  provider_id,
  provider_plan_id,
  name,
  display_name: null,
  plan_type,
  size_mb,
  validity_days,
  cost_ngn,
  is_active: true,
  source: "sync",
  display_order: id,
  synced_at: ago(700),
  ...extra,
})

export const DATA_PLANS: DataPlan[] = [
  plan(1, 1, 8, "101", "MTN 1GB SME 30 days", "SME", 1024, 30, 285),
  plan(2, 1, 8, "102", "MTN 2GB SME 30 days", "SME", 2048, 30, 570, {
    display_name: "MTN 2GB / 30 days",
  }),
  plan(3, 1, 8, "103", "MTN 5GB SME 30 days", "SME", 5120, 30, 1425),
  plan(4, 1, 9, "M10", "MTN 10GB Gifting 30 days", "GIFTING", 10240, 30, 2600),
  plan(
    5,
    2,
    8,
    "201",
    "Airtel 1.5GB Corporate 30 days",
    "CORPORATE",
    1536,
    30,
    430
  ),
  plan(
    6,
    2,
    8,
    "202",
    "Airtel 3GB Corporate 30 days",
    "CORPORATE",
    3072,
    30,
    860
  ),
  plan(
    7,
    2,
    9,
    "A20",
    "Airtel 20GB Gifting 30 days",
    "GIFTING",
    20480,
    30,
    4900
  ),
  plan(8, 3, 8, "301", "Glo 2.9GB Gifting 30 days", "GIFTING", 2970, 30, 900),
  plan(9, 3, 9, "G50", "Glo 7.7GB Gifting 30 days", "GIFTING", 7885, 30, 2300, {
    is_active: false,
  }),
  plan(10, 3, 8, "399", "Glo 1GB Night Plan", "GIFTING", 1024, 1, 100, {
    source: "manual",
    synced_at: null,
  }),
  plan(11, 4, 9, "N5", "9mobile 4.5GB 30 days", "GIFTING", 4608, 30, 1700, {
    is_active: false,
  }),
  plan(12, 1, 8, "110", "MTN 500MB SME 7 days", "SME", 512, 7, 140),
]

/* ---------------------------------- eSIM ---------------------------------- */

export interface EsimPackage {
  id: number
  provider_id: number
  package_code: string
  name: string
  display_name: string | null
  region: string
  countries: string[]
  data_mb: number
  validity_days: number
  cost_usd: number
  hidden: boolean
  is_active: boolean
  override: string | null
  synced_at: string
}

const esim = (
  id: number,
  package_code: string,
  name: string,
  region: string,
  countries: string[],
  data_mb: number,
  validity_days: number,
  cost_usd: number,
  extra: Partial<EsimPackage> = {}
): EsimPackage => ({
  id,
  provider_id: 11,
  package_code,
  name,
  display_name: null,
  region,
  countries,
  data_mb,
  validity_days,
  cost_usd,
  hidden: false,
  is_active: true,
  override: null,
  synced_at: ago(600),
  ...extra,
})

export const ESIM_PACKAGES: EsimPackage[] = [
  esim(
    1,
    "EU-5GB-30",
    "Europe 5GB 30 days",
    "Europe",
    ["DE", "FR", "ES", "IT", "NL", "PT"],
    5120,
    30,
    9.8,
    { display_name: "eSIM Europe 5GB / 30 days", override: "+30%" }
  ),
  esim(
    2,
    "EU-10GB-30",
    "Europe 10GB 30 days",
    "Europe",
    ["DE", "FR", "ES", "IT", "NL", "PT"],
    10240,
    30,
    16.2
  ),
  esim(
    3,
    "US-10GB-30",
    "USA 10GB 30 days",
    "North America",
    ["US"],
    10240,
    30,
    14.5
  ),
  esim(4, "US-3GB-7", "USA 3GB 7 days", "North America", ["US"], 3072, 7, 4.9),
  esim(
    5,
    "AS-5GB-30",
    "Asia 5GB 30 days",
    "Asia",
    ["JP", "KR", "TH", "SG", "MY"],
    5120,
    30,
    11.0
  ),
  esim(
    6,
    "GL-3GB-15",
    "Global 3GB 15 days",
    "Global",
    ["100+ countries"],
    3072,
    15,
    7.5
  ),
  esim(
    7,
    "GL-20GB-30",
    "Global 20GB 30 days",
    "Global",
    ["100+ countries"],
    20480,
    30,
    39.0,
    { hidden: true }
  ),
  esim(
    8,
    "AF-2GB-30",
    "Africa 2GB 30 days",
    "Africa",
    ["ZA", "KE", "GH", "NG", "EG"],
    2048,
    30,
    6.4
  ),
  esim(
    9,
    "ME-5GB-30",
    "Middle East 5GB 30 days",
    "Middle East",
    ["AE", "SA", "QA", "TR"],
    5120,
    30,
    12.9,
    { is_active: false }
  ),
  esim(
    10,
    "UK-5GB-30",
    "United Kingdom 5GB 30 days",
    "Europe",
    ["GB"],
    5120,
    30,
    8.7
  ),
]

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
