/*
 * Settings groups, mirroring GoFlexaBackend's SettingGroup classes
 * (app/Domain/Settings/Groups). Every business value lives here, not in code.
 * Pricing markups have their own pages under /pricing, so that group is not listed.
 */

export type SettingType =
  | "string"
  | "text"
  | "int"
  | "decimal"
  | "bool"
  | "json"
  | "url"
  | "email"
  | "color"
  | "image"
  | "secret"
  | "enum"

export interface SettingField {
  key: string
  label: string
  type: SettingType
  description: string
  value: string | number | boolean | null
  options?: { value: string; label: string }[]
  /** Secrets: whether a value is stored (never returned in full). */
  secretSet?: boolean
  unit?: string
}

export interface SettingSection {
  title: string
  description?: string
  fields: SettingField[]
}

export interface SettingGroup {
  slug: string
  label: string
  description: string
  icon: string
  sections: SettingSection[]
}

const f = {
  str: (
    key: string,
    label: string,
    description: string,
    value: string | null = ""
  ): SettingField => ({ key, label, description, type: "string", value }),
  text: (
    key: string,
    label: string,
    description: string,
    value: string | null = ""
  ): SettingField => ({ key, label, description, type: "text", value }),
  int: (
    key: string,
    label: string,
    description: string,
    value: number,
    unit?: string
  ): SettingField => ({ key, label, description, type: "int", value, unit }),
  dec: (
    key: string,
    label: string,
    description: string,
    value: string,
    unit?: string
  ): SettingField => ({
    key,
    label,
    description,
    type: "decimal",
    value,
    unit,
  }),
  bool: (
    key: string,
    label: string,
    description: string,
    value: boolean
  ): SettingField => ({ key, label, description, type: "bool", value }),
  url: (
    key: string,
    label: string,
    description: string,
    value: string | null = ""
  ): SettingField => ({ key, label, description, type: "url", value }),
  email: (
    key: string,
    label: string,
    description: string,
    value: string | null = ""
  ): SettingField => ({ key, label, description, type: "email", value }),
  json: (
    key: string,
    label: string,
    description: string,
    value: string
  ): SettingField => ({ key, label, description, type: "json", value }),
  image: (
    key: string,
    label: string,
    description: string,
    value: string
  ): SettingField => ({ key, label, description, type: "image", value }),
  secret: (
    key: string,
    label: string,
    description: string,
    secretSet = false
  ): SettingField => ({
    key,
    label,
    description,
    type: "secret",
    value: null,
    secretSet,
  }),
  enum: (
    key: string,
    label: string,
    description: string,
    value: string,
    options: string[]
  ): SettingField => ({
    key,
    label,
    description,
    type: "enum",
    value,
    options: options.map((o) => ({ value: o, label: o })),
  }),
}

export const SETTING_GROUPS: SettingGroup[] = [
  {
    slug: "brand",
    label: "Brand",
    description:
      "Name, logo, colours and contact details. The user app themes itself from these.",
    icon: "Palette",
    sections: [
      {
        title: "Identity",
        fields: [
          f.str(
            "brand.name",
            "Brand name",
            "Shown across the site, emails and notifications.",
            "GoFlexa"
          ),
          f.image(
            "brand.logo_url",
            "Logo",
            "Upload an image or set an https URL.",
            "/brand/goflexa-logo-light.png"
          ),
          f.image(
            "brand.favicon_url",
            "Favicon",
            "Browser tab icon.",
            "/favicon.ico"
          ),
          f.text(
            "brand.footer_text",
            "Footer text",
            "Shown at the bottom of the user app.",
            "© GoFlexa. All rights reserved."
          ),
        ],
      },
      {
        title: "Contact",
        fields: [
          f.email(
            "brand.support_email",
            "Support email",
            "Shown to customers.",
            "help@goflexa.co"
          ),
          f.url(
            "brand.support_telegram",
            "Support Telegram",
            "e.g. https://t.me/handle.",
            "https://t.me/goflexa_support"
          ),
          f.url(
            "brand.support_whatsapp",
            "Support WhatsApp",
            "e.g. https://wa.me/2348012345678. Empty hides WhatsApp.",
            ""
          ),
        ],
      },
      {
        title: "Colour palette",
        description:
          "Light and dark themes. The whole palette is replaced on save.",
        fields: [
          {
            key: "brand.colors.light.primary",
            label: "Light: primary",
            type: "color",
            value: "#FE6303",
            description: "Buttons, links and highlights.",
          },
          {
            key: "brand.colors.light.accent",
            label: "Light: accent",
            type: "color",
            value: "#FFB288",
            description: "Soft highlights.",
          },
          {
            key: "brand.colors.light.background",
            label: "Light: background",
            type: "color",
            value: "#F6F6F7",
            description: "Page background.",
          },
          {
            key: "brand.colors.dark.primary",
            label: "Dark: primary",
            type: "color",
            value: "#FE6303",
            description: "Buttons, links and highlights.",
          },
          {
            key: "brand.colors.dark.background",
            label: "Dark: background",
            type: "color",
            value: "#09090A",
            description: "Page background.",
          },
        ],
      },
    ],
  },
  {
    slug: "features",
    label: "Features",
    description:
      "Maintenance mode, registration and per-vertical switches. Public, so the user app can hide what is off.",
    icon: "ToggleRight",
    sections: [
      {
        title: "Site",
        fields: [
          f.bool(
            "features.maintenance",
            "Maintenance mode",
            "Non-admin API routes answer 503 while this is on.",
            false
          ),
          f.text(
            "features.maintenance_message",
            "Maintenance message",
            "Shown to customers during maintenance.",
            "We're carrying out scheduled maintenance. Please check back shortly."
          ),
          f.bool(
            "features.registration_open",
            "Open registrations",
            "Whether new accounts can register.",
            true
          ),
        ],
      },
      {
        title: "Verticals",
        fields: [
          f.bool(
            "features.numbers",
            "Foreign numbers",
            "Foreign numbers enabled.",
            true
          ),
          f.bool("features.boosting", "Boosting", "Boosting enabled.", true),
          f.bool("features.data", "Data", "Data enabled.", true),
          f.bool("features.esim", "eSIM", "eSIM enabled.", true),
          f.bool(
            "features.logs",
            "Logs / accounts",
            "Logs and accounts enabled.",
            false
          ),
          f.bool(
            "features.funding",
            "Wallet funding",
            "Whether customers can fund their wallets.",
            true
          ),
        ],
      },
    ],
  },
  {
    slug: "payments",
    label: "Payments",
    description:
      "Cryptomus and Bachs keys, limits, fees and the coins and currencies you accept.",
    icon: "CreditCard",
    sections: [
      {
        title: "Limits and fees",
        fields: [
          f.dec(
            "payments.min_deposit_usd",
            "Minimum deposit",
            "Smallest deposit in USD.",
            "10",
            "USD"
          ),
          f.dec(
            "payments.max_deposit_usd",
            "Maximum deposit",
            "Largest single deposit in USD.",
            "5000",
            "USD"
          ),
          f.json(
            "payments.fee",
            "Deposit fee",
            'Taken from the USD received: {"type": "percent"|"flat", "value": "…"}.',
            '{ "type": "percent", "value": "1" }'
          ),
          f.int(
            "payments.reconcile_after_minutes",
            "Reconcile after",
            "Minutes before a pending deposit is re-checked with the gateway.",
            15,
            "min"
          ),
          f.int(
            "payments.pending_expiry_minutes",
            "Pending expiry",
            "Minutes before an unpaid deposit expires.",
            60,
            "min"
          ),
          f.url(
            "payments.return_url",
            "Return URL",
            "Where customers land after paying.",
            "https://goflexa.co/wallet"
          ),
        ],
      },
      {
        title: "Cryptomus",
        fields: [
          f.bool(
            "payments.cryptomus_enabled",
            "Enabled",
            "Accept crypto deposits.",
            true
          ),
          f.str(
            "payments.cryptomus_merchant_id",
            "Merchant ID",
            "From the Cryptomus dashboard.",
            "7f3c2a10-5d1e-4b7a-9d3a-0e6b2c9a1f44"
          ),
          f.secret(
            "payments.cryptomus_payment_api_key",
            "Payment API key",
            "Stored encrypted. Write-only.",
            true
          ),
          f.json(
            "payments.cryptomus_currencies",
            "Coins and networks",
            "Enabled coins and networks.",
            '["USDT:TRON", "USDT:BSC", "BTC", "ETH"]'
          ),
          f.int(
            "payments.cryptomus_lifetime_seconds",
            "Invoice lifetime",
            "How long a crypto invoice stays open.",
            3600,
            "sec"
          ),
          f.bool(
            "payments.cryptomus_credit_underpaid",
            "Credit underpaid",
            "Credit what was received when a payment is short.",
            true
          ),
        ],
      },
      {
        title: "Bachs",
        fields: [
          f.bool(
            "payments.bachs_enabled",
            "Enabled",
            "Accept card and bank deposits.",
            true
          ),
          f.bool(
            "payments.bachs_sandbox",
            "Sandbox mode",
            "Use the Bachs test environment.",
            false
          ),
          f.secret(
            "payments.bachs_secret_key",
            "Secret key",
            "Stored encrypted. Write-only.",
            true
          ),
          f.secret(
            "payments.bachs_webhook_secret",
            "Webhook secret",
            "Used to verify webhook signatures.",
            true
          ),
          f.json(
            "payments.bachs_currencies",
            "Currencies",
            "Local currencies accepted.",
            '["NGN", "GHS", "KES"]'
          ),
          f.bool(
            "payments.bachs_credit_underpaid",
            "Credit underpaid",
            "Credit what was received when a payment is short.",
            false
          ),
        ],
      },
    ],
  },
  {
    slug: "wallet",
    label: "Wallet",
    description: "How balances are shown.",
    icon: "Wallet",
    sections: [
      {
        title: "Display",
        fields: [
          f.int(
            "wallet.display_decimals",
            "Display decimals",
            "Decimal places shown for balances (stored at 4).",
            2
          ),
        ],
      },
    ],
  },
  {
    slug: "limits",
    label: "Spending limits",
    description: "Daily limits applied across the platform.",
    icon: "Gauge",
    sections: [
      {
        title: "Daily spend",
        fields: [
          f.dec(
            "limits.global_daily_usd",
            "Global daily limit",
            "Default maximum a user can spend per day. Empty means no limit. A user's own limit overrides it.",
            "1000",
            "USD"
          ),
        ],
      },
    ],
  },
  {
    slug: "tiers",
    label: "Tiers",
    description:
      "Tier names, benefits and paid-upgrade prices charged from the wallet.",
    icon: "Layers",
    sections: [
      {
        title: "Upgrades",
        fields: [
          f.bool(
            "tiers.upgrade_enabled",
            "Upgrades enabled",
            "Whether users can buy a tier upgrade from their wallet.",
            true
          ),
          f.dec(
            "tiers.upgrade_price_reseller",
            "Reseller upgrade price",
            "Empty means it can't be bought.",
            "10",
            "USD"
          ),
          f.dec(
            "tiers.upgrade_price_api_user",
            "API user upgrade price",
            "Empty means it can't be bought.",
            "25",
            "USD"
          ),
        ],
      },
      {
        title: "Names",
        fields: [
          f.str(
            "tiers.name_end_user",
            "End user name",
            "Display name of the tier.",
            "Starter"
          ),
          f.str(
            "tiers.name_reseller",
            "Reseller name",
            "Display name of the tier.",
            "Reseller"
          ),
          f.str(
            "tiers.name_api_user",
            "API user name",
            "Display name of the tier.",
            "Developer"
          ),
        ],
      },
      {
        title: "Benefits",
        fields: [
          f.json(
            "tiers.benefits_reseller",
            "Reseller benefits",
            "List shown on the pricing page.",
            '["Lower prices on every service", "Priority support"]'
          ),
          f.json(
            "tiers.benefits_api_user",
            "API user benefits",
            "List shown on the pricing page.",
            '["Developer API access", "Lowest prices", "Higher rate limits"]'
          ),
        ],
      },
    ],
  },
  {
    slug: "numbers",
    label: "Foreign numbers",
    description:
      "Supplier keys and behaviour for SMS verification and rentals.",
    icon: "Phone",
    sections: [
      {
        title: "Behaviour",
        fields: [
          f.int(
            "numbers.min_cancel_age_seconds",
            "Minimum cancel age",
            "Seconds before a number can be cancelled.",
            120,
            "sec"
          ),
          f.int(
            "numbers.verification_ttl_minutes",
            "Verification lifetime",
            "How long a verification number stays active.",
            20,
            "min"
          ),
          f.int(
            "numbers.poll_seconds",
            "Poll interval",
            "Seconds between supplier checks.",
            5,
            "sec"
          ),
          f.int(
            "numbers.rental_cancel_window_minutes",
            "Rental cancel window",
            "Minutes a rental can be cancelled after purchase.",
            20,
            "min"
          ),
        ],
      },
      {
        title: "Server 1 (DaisySMS)",
        fields: [
          f.secret(
            "numbers.daisysms_api_key",
            "API key",
            "From the DaisySMS profile page.",
            true
          ),
          f.url(
            "numbers.daisysms_base_url",
            "Base URL",
            "API base URL.",
            "https://daisysms.com/stubs/handler_api.php"
          ),
          f.int(
            "numbers.daisysms_catalog_ttl_minutes",
            "Catalog refresh",
            "Minutes between price list syncs.",
            30,
            "min"
          ),
        ],
      },
      {
        title: "Server 2 (5SIM)",
        fields: [
          f.secret(
            "numbers.fivesim_api_key",
            "API key",
            "Profile → API.",
            true
          ),
          f.url(
            "numbers.fivesim_base_url",
            "Base URL",
            "API base URL.",
            "https://5sim.net/v1"
          ),
          f.enum(
            "numbers.fivesim_currency",
            "Account currency",
            "Currency 5SIM bills in.",
            "USD",
            ["USD", "RUB", "EUR"]
          ),
        ],
      },
      {
        title: "Server 3 (PVADeals)",
        fields: [
          f.secret(
            "numbers.pvadeals_api_key",
            "API key",
            "Settings → API keys.",
            true
          ),
          f.url(
            "numbers.pvadeals_base_url",
            "Base URL",
            "API base URL.",
            "https://prod-v3.pvadeals.com"
          ),
          f.json(
            "numbers.pvadeals_allowed_countries",
            "Allowed countries",
            "ISO codes sold from this server.",
            '["US", "GB", "CA"]'
          ),
        ],
      },
      {
        title: "Server 4 (TextVerified)",
        fields: [
          f.str(
            "numbers.textverified_api_username",
            "API username",
            "Account email.",
            ""
          ),
          f.secret(
            "numbers.textverified_api_key",
            "API key",
            "Stored encrypted.",
            false
          ),
        ],
      },
    ],
  },
  {
    slug: "boosting",
    label: "Boosting",
    description:
      "Sync cadence and refill rules. Panels themselves are managed under Boosting.",
    icon: "Rocket",
    sections: [
      {
        title: "Sync and refills",
        fields: [
          f.int(
            "boosting.status_sync_minutes",
            "Status sync",
            "Minutes between order status checks.",
            5,
            "min"
          ),
          f.int(
            "boosting.status_chunk_size",
            "Status chunk size",
            "Orders checked per request.",
            100
          ),
          f.int(
            "boosting.catalog_sync_hours",
            "Catalog sync",
            "Hours between catalogue syncs.",
            6,
            "h"
          ),
          f.int(
            "boosting.refill_window_days",
            "Refill window",
            "Days a customer can request a refill.",
            30,
            "days"
          ),
          f.int(
            "boosting.refill_cooldown_hours",
            "Refill cooldown",
            "Hours between refill requests.",
            24,
            "h"
          ),
        ],
      },
    ],
  },
  {
    slug: "data",
    label: "Data",
    description:
      "Nigeria data suppliers. Plans, networks and mappings are managed under Data.",
    icon: "Wifi",
    sections: [
      {
        title: "Behaviour",
        fields: [
          f.bool(
            "data.require_prefix_match",
            "Require prefix match",
            "Reject a number whose prefix doesn't match the chosen network.",
            true
          ),
          f.int(
            "data.request_timeout_seconds",
            "Request timeout",
            "Seconds to wait for a supplier.",
            25,
            "sec"
          ),
        ],
      },
      {
        title: "Suppliers",
        fields: [
          f.secret(
            "data.vicom_api_key",
            "Vicom API token",
            'Sent as "Authorization: Token …".',
            true
          ),
          f.url(
            "data.vicom_base_url",
            "Vicom base URL",
            "API base URL.",
            "https://vicom.example/api"
          ),
          f.secret(
            "data.msorg_api_key",
            "Msorg API token",
            "Stored encrypted.",
            true
          ),
          f.url(
            "data.msorg_base_url",
            "Msorg base URL",
            "API base URL.",
            "https://msorg.example/api"
          ),
          f.secret(
            "data.topupmate_api_key",
            "Topupmate API token",
            "Stored encrypted.",
            false
          ),
          f.url(
            "data.topupmate_base_url",
            "Topupmate base URL",
            "API base URL.",
            "https://topupmate.example/api"
          ),
        ],
      },
    ],
  },
  {
    slug: "esim",
    label: "eSIM",
    description: "TextPlug connection and catalogue behaviour.",
    icon: "SimCard",
    sections: [
      {
        title: "TextPlug",
        fields: [
          f.secret(
            "esim.textplug_api_key",
            "API key",
            'Sent as "X-API-KEY".',
            true
          ),
          f.url(
            "esim.textplug_base_url",
            "Base URL",
            "API base URL.",
            "https://textplug.example/api/v1"
          ),
          f.enum(
            "esim.textplug_currency",
            "Account currency",
            "Currency TextPlug bills in.",
            "USD",
            ["USD", "EUR"]
          ),
          f.int(
            "esim.request_timeout_seconds",
            "Request timeout",
            "Seconds to wait for the supplier.",
            30,
            "sec"
          ),
          f.int(
            "esim.catalog_sync_hours",
            "Catalog sync",
            "Hours between syncs.",
            12,
            "h"
          ),
          f.bool(
            "esim.new_packages_hidden",
            "Hide new packages",
            "New packages stay hidden until you list them.",
            true
          ),
        ],
      },
    ],
  },
  {
    slug: "accounts",
    label: "Logs & accounts",
    description:
      "Supplier keys, warranty and stock-safety rules for logs and accounts.",
    icon: "KeyRound",
    sections: [
      {
        title: "Behaviour",
        fields: [
          f.int(
            "accounts.catalog_sync_minutes",
            "Catalog sync",
            "Minutes between syncs.",
            30,
            "min"
          ),
          f.bool(
            "accounts.new_listings_hidden",
            "Hide new listings",
            "New supplier listings stay hidden until you publish them.",
            true
          ),
          f.int(
            "accounts.default_warranty_hours",
            "Default warranty",
            "Hours a replacement can be requested.",
            24,
            "h"
          ),
          f.dec(
            "accounts.balance_buffer_usd",
            "Balance buffer",
            "Block purchases when the supplier balance would fall below this.",
            "20",
            "USD"
          ),
          f.dec(
            "accounts.price_tolerance_pct",
            "Price tolerance",
            "Reject an order when the live supplier price moved more than this.",
            "10",
            "%"
          ),
          f.int(
            "accounts.max_quantity",
            "Maximum quantity",
            "Most accounts in one order.",
            50
          ),
        ],
      },
      {
        title: "Supplier A (AccsZone)",
        fields: [
          f.secret(
            "accounts.accszone_api_key",
            "API key",
            'Sent as "X-API-Key".',
            true
          ),
          f.url(
            "accounts.accszone_base_url",
            "Base URL",
            "API base URL.",
            "https://accszone.com/api/v1"
          ),
        ],
      },
      {
        title: "Supplier B (Acctbank)",
        fields: [
          f.secret(
            "accounts.acctbank_api_key",
            "API key",
            "Stored encrypted.",
            true
          ),
          f.secret(
            "accounts.acctbank_api_secret",
            "API secret",
            "Stored encrypted.",
            true
          ),
          f.url(
            "accounts.acctbank_base_url",
            "Base URL",
            "HTTPS only.",
            "https://app.acctbank.com/api/v1"
          ),
          f.enum(
            "accounts.acctbank_timezone",
            "Timezone",
            "Timezone Acctbank uses for timestamps.",
            "Africa/Lagos",
            ["Africa/Lagos", "UTC", "America/New_York"]
          ),
        ],
      },
      {
        title: "Supplier C (Bulkacc)",
        fields: [
          f.secret(
            "accounts.bulkacc_api_key",
            "API key",
            "Stripped from logs.",
            true
          ),
          f.url(
            "accounts.bulkacc_base_url",
            "Base URL",
            "API base URL.",
            "https://bulkacc.com"
          ),
        ],
      },
    ],
  },
  {
    slug: "orders",
    label: "Order processing",
    description:
      "How often and how long the platform checks suppliers for order progress.",
    icon: "ShoppingCart",
    sections: [
      {
        title: "Polling",
        fields: [
          f.int(
            "orders.poll_initial_seconds",
            "First check after",
            "Seconds before the first supplier check.",
            10,
            "sec"
          ),
          f.int(
            "orders.poll_backoff_max_seconds",
            "Maximum back-off",
            "Longest wait between checks.",
            300,
            "sec"
          ),
          f.int(
            "orders.poll_max_attempts",
            "Maximum checks",
            "Checks before an order goes to review.",
            12
          ),
          f.int(
            "orders.unknown_reconcile_after_seconds",
            "Reconcile unknown after",
            "Seconds before an unknown supplier response is re-checked.",
            900,
            "sec"
          ),
        ],
      },
      {
        title: "Supplier balances",
        fields: [
          f.dec(
            "orders.supplier_low_balance_usd",
            "Low balance alert",
            "The dashboard flags a supplier whose balance is below this.",
            "50",
            "USD"
          ),
          f.int(
            "orders.supplier_balance_cache_seconds",
            "Reuse a balance reading for",
            "Seconds before the dashboard asks a supplier for its balance again.",
            300,
            "sec"
          ),
        ],
      },
    ],
  },
  {
    slug: "referrals",
    label: "Referrals",
    description: "Rewards and commission for referring new customers.",
    icon: "Gift",
    sections: [
      {
        title: "Programme",
        fields: [
          f.bool(
            "referrals.enabled",
            "Referrals enabled",
            "Turn the programme on or off.",
            true
          ),
          f.json(
            "referrals.reward",
            "Sign-up reward",
            'Paid once per referral: {"type": "flat", "value": "…"}.',
            '{ "type": "flat", "value": "1.00" }'
          ),
          f.dec(
            "referrals.qualifying_min_usd",
            "Qualifying spend",
            "What the referred user must spend before the reward is released.",
            "10",
            "USD"
          ),
          f.int(
            "referrals.hold_days",
            "Hold period",
            "Days a reward is held before it is paid.",
            7,
            "days"
          ),
          f.dec(
            "referrals.commission_pct",
            "Commission",
            "Share of the referred user's spend.",
            "2",
            "%"
          ),
          f.int(
            "referrals.commission_days",
            "Commission window",
            "Days commission is earned after sign-up.",
            90,
            "days"
          ),
          f.url(
            "referrals.signup_url",
            "Sign-up URL",
            "Base link used for referral links.",
            "https://goflexa.co/register"
          ),
        ],
      },
    ],
  },
  {
    slug: "support",
    label: "Support",
    description: "Ticket categories and attachment rules.",
    icon: "LifeBuoy",
    sections: [
      {
        title: "Tickets",
        fields: [
          f.json(
            "support.categories",
            "Categories",
            'A list of {"key", "label"}. Removing one leaves existing tickets alone.',
            '[{"key":"order","label":"Order issue"},{"key":"deposit","label":"Deposit / wallet"},{"key":"account","label":"My account"},{"key":"developer","label":"Developer API"},{"key":"other","label":"Something else"}]'
          ),
          f.str(
            "support.response_note",
            "Response note",
            "Short note on reply times on the support page. Empty hides it.",
            "Fast response usually in minutes"
          ),
          f.int(
            "support.max_attachment_mb",
            "Maximum attachment size",
            "Megabytes per file.",
            5,
            "MB"
          ),
          f.int(
            "support.max_attachments",
            "Maximum attachments",
            "Files per message.",
            3
          ),
          f.int(
            "support.auto_close_days",
            "Auto-close after",
            "Days of silence before a ticket closes.",
            7,
            "days"
          ),
          f.int(
            "support.attachment_url_minutes",
            "Attachment link lifetime",
            "Minutes a signed download link works.",
            10,
            "min"
          ),
        ],
      },
    ],
  },
  {
    slug: "auth",
    label: "Authentication",
    description: "Sign-in, verification codes and session rules.",
    icon: "ShieldCheck",
    sections: [
      {
        title: "Sign-up",
        fields: [
          f.enum(
            "auth.phone_requirement",
            "Phone number",
            "Whether a phone number is needed at sign-up.",
            "optional",
            ["required", "optional", "hidden"]
          ),
          f.bool(
            "auth.require_email_verification",
            "Require email verification",
            "Block purchases until the email is verified.",
            true
          ),
          f.bool(
            "auth.allow_username_change",
            "Allow username change",
            "Let users change their username once.",
            true
          ),
          f.bool(
            "auth.check_breached_passwords",
            "Check breached passwords",
            "Reject passwords found in known breaches. Off by default.",
            false
          ),
        ],
      },
      {
        title: "Sign-in and sessions",
        fields: [
          f.int(
            "auth.login_max_attempts",
            "Login attempts",
            "Failed attempts before a lockout.",
            5
          ),
          f.int(
            "auth.login_decay_minutes",
            "Lockout length",
            "Minutes a lockout lasts.",
            15,
            "min"
          ),
          f.int(
            "auth.two_factor_ticket_ttl_seconds",
            "2FA window",
            "Seconds to enter the 2FA code after the password.",
            300,
            "sec"
          ),
          f.int(
            "auth.two_factor_max_attempts",
            "2FA attempts",
            "Wrong codes before the sign-in is cancelled.",
            5
          ),
          f.int(
            "auth.token_ttl_days",
            "Session length",
            "Days a sign-in token stays valid.",
            30,
            "days"
          ),
          f.int(
            "auth.staff_token_ttl_hours",
            "Staff session length",
            "Hours an admin or assistant sign-in stays valid, wherever they sign in.",
            12,
            "hours"
          ),
          f.bool(
            "auth.require_staff_2fa",
            "Require 2FA for staff",
            "Admins and assistants must turn on two-factor before using the admin panel.",
            true
          ),
          f.bool(
            "auth.notify_new_login",
            "New login alert",
            "Email users when a new device signs in.",
            true
          ),
        ],
      },
      {
        title: "Email codes",
        fields: [
          f.int(
            "auth.code_ttl_minutes",
            "Code lifetime",
            "Minutes a verification or reset code works.",
            15,
            "min"
          ),
          f.int(
            "auth.code_max_attempts",
            "Code attempts",
            "Wrong codes before the code is cancelled.",
            5
          ),
          f.int(
            "auth.code_resend_cooldown_seconds",
            "Resend cooldown",
            "Seconds before a new code can be sent.",
            60,
            "sec"
          ),
        ],
      },
    ],
  },
  {
    slug: "devapi",
    label: "Developer API",
    description: "Who can use the developer API and how fast.",
    icon: "Code",
    sections: [
      {
        title: "Access",
        fields: [
          f.bool(
            "devapi.enabled",
            "API enabled",
            "Turn the developer API on or off.",
            true
          ),
          f.json(
            "devapi.allowed_tiers",
            "Allowed tiers",
            "Tiers that may create tokens.",
            '["api_user"]'
          ),
          f.int(
            "devapi.rate_per_minute",
            "Rate limit",
            "Requests per minute per token.",
            120,
            "req/min"
          ),
          f.int("devapi.max_tokens", "Maximum tokens", "Tokens per user.", 5),
        ],
      },
    ],
  },
  {
    slug: "mail",
    label: "Mail",
    description: "SMTP credentials and sender identity for system emails.",
    icon: "Mail",
    sections: [
      {
        title: "SMTP",
        fields: [
          f.str("mail.host", "Host", "SMTP server.", "smtp.goflexa.co"),
          f.int("mail.port", "Port", "SMTP port.", 465),
          f.enum("mail.scheme", "Encryption", "Connection type.", "smtps", [
            "smtp",
            "smtps",
          ]),
          f.str(
            "mail.username",
            "Username",
            "SMTP username.",
            "no-reply@goflexa.co"
          ),
          f.secret(
            "mail.password",
            "Password",
            "Stored encrypted. Write-only.",
            true
          ),
        ],
      },
      {
        title: "Sender",
        fields: [
          f.email(
            "mail.from_address",
            "From address",
            "Sender email.",
            "no-reply@goflexa.co"
          ),
          f.str("mail.from_name", "From name", "Sender name.", "GoFlexa"),
        ],
      },
    ],
  },
  {
    slug: "telegram",
    label: "Telegram",
    description:
      "Customer notifications and staff alerts through a Telegram bot.",
    icon: "Send",
    sections: [
      {
        title: "Bot",
        fields: [
          f.secret(
            "telegram.bot_token",
            "Bot token",
            "From @BotFather. Telegram is off while empty.",
            true
          ),
          f.str(
            "telegram.bot_username",
            "Bot username",
            "Used for link codes.",
            "GoFlexaBot"
          ),
          f.secret(
            "telegram.webhook_token",
            "Webhook token",
            "Secret in the webhook URL.",
            true
          ),
          f.str(
            "telegram.admin_chat_id",
            "Admin chat ID",
            "Chat or group that receives staff alerts.",
            "-1002233445566"
          ),
          f.int(
            "telegram.link_code_minutes",
            "Link code lifetime",
            "Minutes a link code works.",
            10,
            "min"
          ),
        ],
      },
    ],
  },
]

export const settingGroupBySlug = (slug: string): SettingGroup | undefined =>
  SETTING_GROUPS.find((g) => g.slug === slug)
