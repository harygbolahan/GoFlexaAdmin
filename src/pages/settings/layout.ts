import {
  Clock,
  Code,
  CreditCard,
  Gauge,
  Gift,
  KeyRound,
  Layers,
  LifeBuoy,
  Mail,
  Palette,
  Phone,
  Radar,
  Rocket,
  Send,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  ToggleRight,
  Upload,
  Wallet,
  Wifi,
  type LucideIcon,
} from "lucide-react"
import type { FieldEditor } from "./json-controls"

/*
 * How the settings pages are laid out: group order, labels, sections and
 * units. Values, types, options, defaults and descriptions come from the API
 * (GET /admin/settings). A backend key missing here still shows, in an
 * "Other" section, and a backend group missing here gets a plain page.
 */

export interface FieldLayout {
  key: string
  label: string
  unit?: string
  /** Replaces the API description when it reads badly in a form. */
  hint?: string
  /** A special editor instead of the one the type implies. */
  control?: "palette" | "timezone" | "code"
  /** A friendly editor for a JSON setting, instead of the raw text box. */
  editor?: FieldEditor
  /** Turning this switch off asks for confirmation first (shown in the dialog). */
  confirmOff?: string
}

export interface SectionLayout {
  title: string
  description?: string
  fields: FieldLayout[]
  /** A tool shown under the fields. */
  tool?: "x-conversions-check"
}

export interface GroupLayout {
  slug: string
  label: string
  description: string
  icon: LucideIcon
  sections: SectionLayout[]
}

/** Settings groups that have their own pages elsewhere, so the index leaves them out. */
export const GROUPS_ELSEWHERE = ["pricing"]

const MARKUP_FEE: FieldEditor = {
  kind: "amount",
  types: [
    {
      value: "percent",
      label: "Percent",
      unit: "%",
      help: "Taken as a percentage of the USD received.",
    },
    {
      value: "flat",
      label: "Flat",
      unit: "USD",
      help: "A fixed USD amount taken from every deposit.",
    },
  ],
}

const REFERRAL_REWARD: FieldEditor = {
  kind: "amount",
  types: [
    {
      value: "fixed",
      label: "Fixed",
      unit: "USD",
      help: "The same USD amount every time, whatever the first purchase costs.",
    },
    {
      value: "percent",
      label: "Percent",
      unit: "%",
      help: "A percent of the invited person's first purchase, e.g. 5% of a $20 order = $1.00.",
    },
  ],
}

const BACHS_CURRENCIES: FieldEditor = {
  kind: "choices",
  options: [
    ["USD", "US dollar (USD)"],
    ["NGN", "Nigerian naira (NGN)"],
    ["GHS", "Ghanaian cedi (GHS)"],
    ["KES", "Kenyan shilling (KES)"],
    ["MWK", "Malawian kwacha (MWK)"],
    ["RWF", "Rwandan franc (RWF)"],
    ["TZS", "Tanzanian shilling (TZS)"],
    ["UGX", "Ugandan shilling (UGX)"],
    ["XAF", "Central African CFA (XAF)"],
    ["XOF", "West African CFA (XOF)"],
    ["ZMW", "Zambian kwacha (ZMW)"],
  ].map(([value, label]) => ({ value, label })),
}

const BACHS_METHODS: FieldEditor = {
  kind: "choices",
  options: [
    ["USD_CARD", "Card (USD)"],
    ["NGN_CARD", "Card (NGN)"],
    ["NGN_BANK_TRANSFER", "Bank transfer (NGN)"],
    ["MOMO_GHS", "Mobile money, Ghana (GHS)"],
    ["MOMO_KES", "Mobile money, Kenya (KES)"],
    ["MOMO_TZS", "Mobile money, Tanzania (TZS)"],
    ["MOMO_UGX", "Mobile money, Uganda (UGX)"],
    ["MOMO_XAF", "Mobile money, Central Africa (XAF)"],
    ["MOMO_XOF", "Mobile money, West Africa (XOF)"],
    ["MOMO_RWF", "Mobile money, Rwanda (RWF)"],
    ["MOMO_MWK", "Mobile money, Malawi (MWK)"],
    ["MOMO_ZMW", "Mobile money, Zambia (ZMW)"],
    ["CRYPTO", "Crypto / stablecoin"],
  ].map(([value, label]) => ({ value, label })),
}

export const SETTINGS_LAYOUT: GroupLayout[] = [
  {
    slug: "brand",
    label: "Brand",
    description:
      "Name, logo, colours and contact details. The user app themes itself from these.",
    icon: Palette,
    sections: [
      {
        title: "Identity",
        fields: [
          { key: "brand.name", label: "Brand name" },
          {
            key: "brand.logo_url",
            label: "Logo",
            hint: "Upload a PNG, WebP or SVG, or paste an https URL.",
          },
          {
            key: "brand.logo_dark_url",
            label: "Logo for dark backgrounds",
            hint: "Shown at the top of every email. Upload a PNG with light lettering.",
          },
          {
            key: "brand.favicon_url",
            label: "Favicon",
            hint: "Browser tab icon. Upload a PNG, WebP or SVG, or paste an https URL.",
          },
          { key: "brand.footer_text", label: "Footer text" },
        ],
      },
      {
        title: "Contact",
        fields: [
          { key: "brand.support_email", label: "Support email" },
          { key: "brand.support_telegram", label: "Support Telegram" },
          { key: "brand.support_whatsapp", label: "Support WhatsApp" },
          {
            key: "brand.instagram_url",
            label: "Instagram link",
            hint: "Shown in the website footer. Leave empty to hide.",
          },
          {
            key: "brand.x_url",
            label: "X (Twitter) link",
            hint: "Shown in the website footer. Leave empty to hide.",
          },
          {
            key: "brand.tiktok_url",
            label: "TikTok link",
            hint: "Shown in the website footer. Leave empty to hide.",
          },
        ],
      },
      {
        title: "Colour palette",
        description:
          "Light and dark themes. The whole palette is saved together.",
        fields: [
          {
            key: "brand.colors",
            label: "Palette",
            control: "palette",
            hint: "Five colour roles for each theme.",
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
    icon: ToggleRight,
    sections: [
      {
        title: "Site",
        fields: [
          { key: "features.maintenance", label: "Maintenance mode" },
          { key: "features.maintenance_message", label: "Maintenance message" },
          { key: "features.registration_open", label: "Open registrations" },
        ],
      },
      {
        title: "Verticals",
        fields: [
          {
            key: "features.numbers",
            label: "Foreign numbers",
            confirmOff: "Customers can no longer buy foreign numbers.",
          },
          {
            key: "features.rentals",
            label: "Number rentals",
            confirmOff:
              "Customers can no longer rent numbers. Rentals already bought keep working.",
          },
          {
            key: "features.boosting",
            label: "Boosting",
            confirmOff: "Customers can no longer place boosting orders.",
          },
          {
            key: "features.data",
            label: "Data",
            confirmOff: "Customers can no longer buy data.",
          },
          {
            key: "features.airtime",
            label: "Airtime",
            confirmOff: "Customers can no longer buy airtime.",
          },
          { key: "features.tutorials", label: "Tutorials page" },
          {
            key: "features.esim",
            label: "eSIM",
            confirmOff: "Customers can no longer buy eSIMs.",
          },
          {
            key: "features.logs",
            label: "Verified Social Media Accounts",
            confirmOff: "Customers can no longer buy logs and accounts.",
          },
          {
            key: "features.funding",
            label: "Wallet funding",
            confirmOff: "Customers can no longer fund their wallets.",
          },
          {
            key: "features.proxy",
            label: "Proxies",
            confirmOff:
              "Proxies disappear from the user app's menu and Home page.",
          },
          {
            key: "features.giftcards",
            label: "Gift cards",
            confirmOff:
              "Gift cards disappear from the user app's menu and Home page.",
          },
        ],
      },
      {
        title: "Coming soon",
        description:
          'While on, the service is listed with a "Soon" badge and opens a coming-soon page instead of the shop. Turning it off launches the service.',
        fields: [
          {
            key: "features.esim_coming_soon",
            label: "eSIM coming soon",
            hint: "While on, eSIM purchases are refused, including through the API.",
            confirmOff:
              "eSIM goes live: customers can buy eSIMs straight away. Make sure the TextPlug key is set and the packages you want are visible.",
          },
          {
            key: "features.proxy_coming_soon",
            label: "Proxies coming soon",
            confirmOff:
              'There\'s no proxy shop yet, so customers will see "not available yet" instead of the coming-soon page.',
          },
          {
            key: "features.giftcards_coming_soon",
            label: "Gift cards coming soon",
            confirmOff:
              'There\'s no gift card shop yet, so customers will see "not available yet" instead of the coming-soon page.',
          },
        ],
      },
    ],
  },
  {
    slug: "payments",
    label: "Payments",
    description:
      "Cryptomus and Bachs keys, limits, fees and the coins and currencies you accept, plus the old bank accounts (PocketFi, PaymentPoint).",
    icon: CreditCard,
    sections: [
      {
        title: "Limits and fees",
        fields: [
          {
            key: "payments.min_deposit_usd",
            label: "Minimum deposit",
            unit: "USD",
          },
          {
            key: "payments.max_deposit_usd",
            label: "Maximum deposit",
            unit: "USD",
          },
          { key: "payments.fee", label: "Deposit fee", editor: MARKUP_FEE },
          {
            key: "payments.reconcile_after_minutes",
            label: "Reconcile after",
            unit: "min",
          },
          {
            key: "payments.pending_expiry_minutes",
            label: "Pending expiry",
            unit: "min",
          },
          { key: "payments.return_url", label: "Return URL" },
        ],
      },
      {
        title: "Cryptomus",
        fields: [
          {
            key: "payments.cryptomus_enabled",
            label: "Enabled",
            confirmOff: "Customers can no longer pay with crypto.",
          },
          { key: "payments.cryptomus_merchant_id", label: "Merchant ID" },
          {
            key: "payments.cryptomus_payment_api_key",
            label: "Payment API key",
          },
          {
            key: "payments.cryptomus_currencies",
            label: "Coins and networks",
            hint: "The coins customers can pay with. Leave empty to use every coin on your Cryptomus merchant account.",
            editor: {
              kind: "records",
              itemLabel: "Coin",
              addLabel: "Add a coin",
              columns: [
                {
                  name: "currency",
                  label: "Coin",
                  placeholder: "USDT",
                  case: "upper",
                },
                {
                  name: "network",
                  label: "Network",
                  placeholder: "tron",
                  case: "lower",
                },
              ],
            },
          },
          {
            key: "payments.cryptomus_lifetime_seconds",
            label: "Invoice lifetime",
            unit: "sec",
          },
          {
            key: "payments.cryptomus_credit_underpaid",
            label: "Credit underpaid",
          },
          {
            key: "payments.cryptomus_allowed_ips",
            label: "Allowed webhook IPs",
            hint: "Webhooks from any other address are refused. Cryptomus sends from 91.227.144.54. Leave empty if a proxy hides the sender's IP.",
            editor: { kind: "tags", placeholder: "e.g. 91.227.144.54" },
          },
        ],
      },
      {
        title: "Bachs",
        fields: [
          {
            key: "payments.bachs_enabled",
            label: "Enabled",
            confirmOff: "Customers can no longer pay by card or bank.",
          },
          { key: "payments.bachs_sandbox", label: "Sandbox mode" },
          { key: "payments.bachs_secret_key", label: "Secret key" },
          { key: "payments.bachs_webhook_secret", label: "Webhook secret" },
          {
            key: "payments.bachs_currencies",
            label: "Currencies",
            hint: "Currencies customers can deposit in. Anything other than USD needs an exchange rate.",
            editor: BACHS_CURRENCIES,
          },
          {
            key: "payments.bachs_payment_methods",
            label: "Payment methods",
            hint: "Ways to pay shown at checkout. Tick none to let Bachs choose.",
            editor: BACHS_METHODS,
          },
          { key: "payments.bachs_credit_underpaid", label: "Credit underpaid" },
          {
            key: "payments.bachs_webhook_tolerance_seconds",
            label: "Webhook time tolerance",
            unit: "sec",
          },
        ],
      },
      {
        title: "PocketFi (old bank accounts)",
        description:
          "Imported customers can keep paying into the bank account numbers they had before. Each transfer is converted from NGN at the admin rate, the deposit fee is taken, and the rest goes to their wallet. Point the PocketFi webhook at /api/v1/webhooks/pocketfi on the API domain. Turn it off at the end of the transition period.",
        fields: [
          {
            key: "payments.pocketfi_enabled",
            label: "Accept transfers",
            confirmOff:
              "Transfers into old account numbers stop being credited. The money still reaches PocketFi.",
          },
          { key: "payments.pocketfi_webhook_secret", label: "Webhook secret" },
        ],
      },
      {
        title: "PaymentPoint (old bank accounts)",
        description:
          "The same for the customers' old PaymentPoint account numbers. Point the PaymentPoint webhook at /api/v1/webhooks/paymentpoint on the API domain.",
        fields: [
          {
            key: "payments.paymentpoint_enabled",
            label: "Accept transfers",
            confirmOff:
              "Transfers into old PaymentPoint account numbers stop being credited. The money still reaches PaymentPoint.",
          },
          { key: "payments.paymentpoint_secret_key", label: "Secret key" },
        ],
      },
    ],
  },
  {
    slug: "wallet",
    label: "Wallet",
    description: "How balances are shown.",
    icon: Wallet,
    sections: [
      {
        title: "Display",
        fields: [{ key: "wallet.display_decimals", label: "Display decimals" }],
      },
    ],
  },
  {
    slug: "business",
    label: "Business time",
    description: "The time zone your days follow, from midnight to midnight.",
    icon: Clock,
    sections: [
      {
        title: "Time zone",
        fields: [
          {
            key: "business.timezone",
            label: "Business time zone",
            control: "timezone",
          },
        ],
      },
    ],
  },
  {
    slug: "limits",
    label: "Spending limits",
    description: "Daily limits applied across the platform.",
    icon: Gauge,
    sections: [
      {
        title: "Daily spend",
        fields: [
          {
            key: "limits.global_daily_usd",
            label: "Global daily limit",
            unit: "USD",
          },
        ],
      },
    ],
  },
  {
    slug: "levels",
    label: "Levels",
    description:
      "Spend levels: customers move up on their own as their total spending passes each threshold, and each level takes a percentage off every price.",
    icon: Layers,
    sections: [
      {
        title: "Levels",
        fields: [
          {
            key: "levels.list",
            label: "Levels, lowest first",
            hint: "Minimum spend is in USD, net of refunds. The first level must start at 0, and each one needs more spending than the one before. Discount is a percentage off the marked-up price; it never takes a sale below cost plus the minimum margin (Pricing).",
            editor: {
              kind: "records",
              itemLabel: "Level",
              addLabel: "Add a level",
              slug: { from: "name", to: "key", max: 20 },
              columns: [
                { name: "name", label: "Name", placeholder: "Rising" },
                {
                  name: "key",
                  label: "Key (letters, digits, _)",
                  placeholder: "rising",
                  case: "lower",
                },
                {
                  name: "min_spend",
                  label: "Minimum spend (USD)",
                  placeholder: "25",
                },
                {
                  name: "discount_pct",
                  label: "Discount (%)",
                  placeholder: "1",
                },
                {
                  name: "benefits",
                  label: "Benefits, one per line",
                  placeholder: "1% off every service",
                  lines: true,
                  wide: true,
                },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    slug: "numbers",
    label: "Foreign numbers",
    description:
      "Supplier keys and behaviour for SMS verification and rentals.",
    icon: Phone,
    sections: [
      {
        title: "Behaviour",
        fields: [
          {
            key: "numbers.min_cancel_age_seconds",
            label: "Minimum cancel age",
            unit: "sec",
          },
          {
            key: "numbers.verification_ttl_minutes",
            label: "Verification lifetime",
            unit: "min",
          },
          { key: "numbers.poll_seconds", label: "Poll interval", unit: "sec" },
          {
            key: "numbers.rental_cancel_window_minutes",
            label: "Rental cancel window",
            unit: "min",
          },
          { key: "numbers.rental_renewals_enabled", label: "Rental renewals" },
          {
            key: "numbers.rental_renewal_grace_minutes",
            label: "Wait for a renewal",
            unit: "min",
          },
          {
            key: "numbers.price_cache_seconds",
            label: "Reuse live prices for",
            unit: "sec",
          },
          {
            key: "numbers.catalog_cache_seconds",
            label: "Keep catalogue pages ready for",
            hint: "Customers browse ready-made pages instead of re-reading and re-pricing the catalogue each time. Syncs, price changes and hiding a service refresh them at once; this is the longest they are kept. 0 turns it off.",
            unit: "sec",
          },
        ],
      },
      {
        title: "Popular first",
        description:
          "What customers see at the top of the country and service pickers, under a Popular heading, in the order you set. Everything else follows A to Z.",
        fields: [
          {
            key: "numbers.popular_countries",
            label: "Popular countries",
            hint: "Two-letter country codes, e.g. US, GB, CA, NG, IN. Their flags show in the picker. Leave empty to list every country A to Z.",
            editor: { kind: "tags", placeholder: "e.g. NG", upper: true },
          },
          {
            key: "numbers.popular_services",
            label: "Popular services",
            hint: "Service names as customers see them, e.g. WhatsApp, Telegram. Not case sensitive. Leave empty to list every service A to Z.",
            editor: {
              kind: "lines",
              placeholder: "e.g. WhatsApp",
              addLabel: "Add a service",
            },
          },
        ],
      },
      {
        title: "DaisySMS",
        fields: [
          { key: "numbers.daisysms_api_key", label: "API key" },
          { key: "numbers.daisysms_base_url", label: "Base URL" },
          { key: "numbers.daisysms_webhook_token", label: "Webhook token" },
          {
            key: "numbers.daisysms_catalog_ttl_minutes",
            label: "Catalog refresh",
            unit: "min",
          },
          {
            key: "numbers.daisysms_rental_days",
            label: "Rental lengths",
            hint: "How long a customer can rent a number for. DaisySMS charges its daily price for each day.",
            editor: {
              kind: "tags",
              numeric: true,
              suffix: "days",
              placeholder: "Days, e.g. 7",
            },
          },
          {
            key: "numbers.daisysms_option_surcharge_pct",
            label: "Area code / carrier surcharge",
            unit: "%",
          },
        ],
      },
      {
        title: "5SIM",
        description:
          "Every country 5SIM sells in is listed: one service per country and app, at the cheapest operator in stock. Out-of-stock services drop off until 5SIM has stock again. To stop selling a country or app, hide it on the Numbers page.",
        fields: [
          { key: "numbers.fivesim_api_key", label: "API key" },
          { key: "numbers.fivesim_base_url", label: "Base URL" },
          { key: "numbers.fivesim_currency", label: "Account currency" },
          {
            key: "numbers.fivesim_catalog_ttl_minutes",
            label: "Catalog refresh",
            unit: "min",
            hint: "Each refresh downloads 5SIM's whole price list (about 10 MB). Prices are checked live again at purchase.",
          },
        ],
      },
      {
        title: "PVADeals",
        fields: [
          { key: "numbers.pvadeals_api_key", label: "API key" },
          { key: "numbers.pvadeals_base_url", label: "Base URL" },
          { key: "numbers.pvadeals_webhook_token", label: "Webhook token" },
          {
            key: "numbers.pvadeals_allowed_countries",
            label: "Allowed countries",
            hint: "Countries customers can buy PVADeals numbers for.",
            editor: {
              kind: "choices",
              options: [
                { value: "US", label: "United States" },
                { value: "UK", label: "United Kingdom" },
              ],
            },
          },
          {
            key: "numbers.pvadeals_catalog_ttl_minutes",
            label: "Catalog refresh",
            unit: "min",
          },
        ],
      },
      {
        title: "TextVerified",
        fields: [
          { key: "numbers.textverified_api_username", label: "API username" },
          { key: "numbers.textverified_api_key", label: "API key" },
          { key: "numbers.textverified_base_url", label: "Base URL" },
          {
            key: "numbers.textverified_catalog_ttl_minutes",
            label: "Catalog refresh",
            unit: "min",
          },
        ],
      },
    ],
  },
  {
    slug: "boosting",
    label: "Boosting",
    description:
      "Sync cadence and refill rules. Panels themselves are managed under Boosting.",
    icon: Rocket,
    sections: [
      {
        title: "Sync and refills",
        fields: [
          {
            key: "boosting.status_sync_minutes",
            label: "Status sync",
            unit: "min",
          },
          { key: "boosting.status_chunk_size", label: "Status chunk size" },
          {
            key: "boosting.catalog_sync_hours",
            label: "Catalog sync",
            unit: "h",
          },
          {
            key: "boosting.refill_window_days",
            label: "Refill window",
            unit: "days",
          },
          {
            key: "boosting.refill_cooldown_hours",
            label: "Refill cooldown",
            unit: "h",
          },
        ],
      },
    ],
  },
  {
    slug: "data",
    label: "Data",
    description:
      "Nigeria data suppliers. Plans, networks and mappings are managed under Data.",
    icon: Wifi,
    sections: [
      {
        title: "Behaviour",
        fields: [
          { key: "data.require_prefix_match", label: "Require prefix match" },
          {
            key: "data.request_timeout_seconds",
            label: "Request timeout",
            unit: "sec",
          },
        ],
      },
      {
        title: "Airtime",
        fields: [
          { key: "data.airtime_provider", label: "Airtime supplier" },
          {
            key: "data.airtime_min_ngn",
            label: "Smallest top-up",
            unit: "NGN",
          },
          { key: "data.airtime_max_ngn", label: "Largest top-up", unit: "NGN" },
          {
            key: "data.airtime_cost_pct",
            label: "Supplier charges",
            unit: "% of face value",
          },
        ],
      },
      {
        title: "Vicom",
        fields: [
          { key: "data.vicom_api_key", label: "API token" },
          { key: "data.vicom_base_url", label: "Base URL" },
          { key: "data.vicom_requery_path", label: "Status check path" },
          {
            key: "data.vicom_plan_types",
            label: "Plan types to sync",
            hint: "Vicom plan types to bring in, e.g. SME, GIFTING, CORPORATE. Empty: every type.",
            editor: { kind: "tags", placeholder: "e.g. GIFTING" },
          },
          { key: "data.vicom_balance_path", label: "Balance path" },
          { key: "data.vicom_plans_path", label: "Plan list path" },
          { key: "data.vicom_data_path", label: "Data purchase path" },
          { key: "data.vicom_airtime_path", label: "Airtime purchase path" },
        ],
      },
      {
        title: "Msorg",
        fields: [
          { key: "data.msorg_api_key", label: "API token" },
          { key: "data.msorg_base_url", label: "Base URL" },
          { key: "data.msorg_requery_path", label: "Status check path" },
          { key: "data.msorg_webhook_secret", label: "Webhook signing secret" },
          { key: "data.msorg_balance_path", label: "Balance path" },
          {
            key: "data.msorg_plans_path",
            label: "Plan list path",
            hint: "The plan list comes with the user endpoint (Dataplans).",
          },
          { key: "data.msorg_data_path", label: "Data purchase path" },
          { key: "data.msorg_airtime_path", label: "Airtime purchase path" },
        ],
      },
      {
        title: "Topupmate",
        fields: [
          { key: "data.topupmate_api_key", label: "API token" },
          { key: "data.topupmate_base_url", label: "Base URL" },
          { key: "data.topupmate_requery_path", label: "Status check path" },
          { key: "data.topupmate_balance_path", label: "Balance path" },
          { key: "data.topupmate_data_path", label: "Data purchase path" },
          {
            key: "data.topupmate_airtime_path",
            label: "Airtime purchase path",
          },
        ],
      },
    ],
  },
  {
    slug: "esim",
    label: "eSIM",
    description:
      "TextPlug connection, catalogue behaviour and device compatibility.",
    icon: Smartphone,
    sections: [
      {
        title: "TextPlug",
        fields: [
          { key: "esim.textplug_api_key", label: "API key" },
          { key: "esim.textplug_base_url", label: "Base URL" },
          { key: "esim.textplug_currency", label: "Account currency" },
          {
            key: "esim.request_timeout_seconds",
            label: "Request timeout",
            unit: "sec",
          },
          { key: "esim.catalog_sync_hours", label: "Catalog sync", unit: "h" },
          { key: "esim.new_packages_hidden", label: "Hide new packages" },
        ],
      },
      {
        title: "Customers",
        fields: [
          {
            key: "esim.compatibility",
            label: "Compatible devices",
            hint: "eSIM-capable phones, shown to customers before they buy.",
            editor: {
              kind: "records",
              itemLabel: "Brand",
              addLabel: "Add a brand",
              columns: [
                {
                  name: "brand",
                  label: "Brand",
                  placeholder: "Apple",
                  wide: true,
                },
                {
                  name: "models",
                  label: "Models (one per line)",
                  placeholder: "iPhone XR\niPhone 11",
                  lines: true,
                },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    slug: "accounts",
    label: "Verified Social Media Accounts",
    description:
      "Supplier keys, warranty and stock-safety rules for logs and accounts.",
    icon: KeyRound,
    sections: [
      {
        title: "Popular first",
        description:
          "The platforms customers see at the top of the platform list, under a Popular heading, in the order you set. Everything else follows the category order.",
        fields: [
          {
            key: "accounts.popular_platforms",
            label: "Popular platforms",
            hint: "Platform names as customers see them, e.g. Facebook, TikTok. A name matches the start of the category name, so Facebook covers Facebook Accounts. Not case sensitive. Leave empty to use the category order only.",
            editor: {
              kind: "lines",
              placeholder: "e.g. Facebook",
              addLabel: "Add a platform",
            },
          },
        ],
      },
      {
        title: "Behaviour",
        fields: [
          {
            key: "accounts.catalog_sync_minutes",
            label: "Catalog sync",
            unit: "min",
          },
          { key: "accounts.new_listings_hidden", label: "Hide new listings" },
          { key: "accounts.auto_map_categories", label: "Auto-map categories" },
          {
            key: "accounts.default_warranty_hours",
            label: "Default warranty",
            unit: "h",
          },
          {
            key: "accounts.balance_buffer_usd",
            label: "Balance buffer",
            unit: "USD",
          },
          {
            key: "accounts.price_tolerance_pct",
            label: "Price tolerance",
            unit: "%",
          },
          { key: "accounts.max_quantity", label: "Maximum quantity" },
          {
            key: "accounts.request_timeout_seconds",
            label: "Request timeout",
            unit: "sec",
          },
          {
            key: "accounts.balance_cache_seconds",
            label: "Reuse a balance reading for",
            unit: "sec",
          },
          {
            key: "accounts.live_check_cache_seconds",
            label: "Reuse a live check for",
            unit: "sec",
          },
        ],
      },
      {
        title: "Warranty claims",
        fields: [
          {
            key: "accounts.assistants_can_refund_claims",
            label: "Assistants can refund claims",
          },
        ],
      },
      {
        title: "Supplier A (AccsZone)",
        fields: [
          { key: "accounts.accszone_api_key", label: "API key" },
          { key: "accounts.accszone_base_url", label: "Base URL" },
        ],
      },
      {
        title: "Supplier B (Acctbank)",
        fields: [
          { key: "accounts.acctbank_api_key", label: "API key" },
          { key: "accounts.acctbank_api_secret", label: "API secret" },
          { key: "accounts.acctbank_base_url", label: "Base URL" },
          {
            key: "accounts.acctbank_timezone",
            label: "Time zone",
            control: "timezone",
          },
        ],
      },
      {
        title: "Supplier C (Bulkacc)",
        fields: [
          { key: "accounts.bulkacc_api_key", label: "API key" },
          { key: "accounts.bulkacc_base_url", label: "Base URL" },
        ],
      },
    ],
  },
  {
    slug: "orders",
    label: "Order processing",
    description:
      "How often and how long the platform checks suppliers for order progress.",
    icon: ShoppingCart,
    sections: [
      {
        title: "Polling",
        fields: [
          {
            key: "orders.poll_initial_seconds",
            label: "First check after",
            unit: "sec",
          },
          {
            key: "orders.poll_backoff_max_seconds",
            label: "Maximum back-off",
            unit: "sec",
          },
          { key: "orders.poll_max_attempts", label: "Maximum checks" },
          {
            key: "orders.unknown_reconcile_after_seconds",
            label: "Reconcile unknown after",
            unit: "sec",
          },
        ],
      },
      {
        title: "Supplier balances",
        fields: [
          {
            key: "orders.supplier_low_balance_usd",
            label: "Low balance alert",
            unit: "USD",
          },
          {
            key: "orders.supplier_balance_cache_seconds",
            label: "Reuse a balance reading for",
            unit: "sec",
          },
        ],
      },
      {
        title: "Supplier call log",
        fields: [
          { key: "orders.supplier_log_enabled", label: "Log supplier calls" },
          {
            key: "orders.supplier_log_days",
            label: "Keep the log for",
            unit: "days",
          },
        ],
      },
    ],
  },
  {
    slug: "referrals",
    label: "Referrals",
    description: "Rewards and commission for referring new customers.",
    icon: Gift,
    sections: [
      {
        title: "Programme",
        fields: [
          { key: "referrals.enabled", label: "Referrals enabled" },
          {
            key: "referrals.reward",
            label: "First-purchase reward",
            editor: REFERRAL_REWARD,
          },
          {
            key: "referrals.qualifying_min_usd",
            label: "Qualifying spend",
            unit: "USD",
          },
          { key: "referrals.hold_days", label: "Hold period", unit: "days" },
          { key: "referrals.commission_pct", label: "Commission", unit: "%" },
          {
            key: "referrals.commission_days",
            label: "Commission window",
            unit: "days",
          },
          { key: "referrals.signup_url", label: "Sign-up URL" },
        ],
      },
    ],
  },
  {
    slug: "support",
    label: "Support",
    description: "Ticket categories and attachment rules.",
    icon: LifeBuoy,
    sections: [
      {
        title: "Tickets",
        fields: [
          {
            key: "support.categories",
            label: "Categories",
            hint: "What customers can pick when opening a ticket. Removing one keeps its existing tickets.",
            editor: {
              kind: "records",
              itemLabel: "Category",
              addLabel: "Add a category",
              slug: { from: "label", to: "key" },
              columns: [
                {
                  name: "label",
                  label: "Name shown to customers",
                  placeholder: "Order issue",
                },
                {
                  name: "key",
                  label: "Key (set once, don't change)",
                  placeholder: "order",
                },
              ],
            },
          },
          { key: "support.response_note", label: "Response note" },
          {
            key: "support.max_attachment_mb",
            label: "Maximum attachment size",
            unit: "MB",
          },
          { key: "support.max_attachments", label: "Maximum attachments" },
          {
            key: "support.auto_close_days",
            label: "Auto-close after",
            unit: "days",
          },
          {
            key: "support.attachment_url_minutes",
            label: "Attachment link lifetime",
            unit: "min",
          },
        ],
      },
    ],
  },
  {
    slug: "auth",
    label: "Authentication",
    description: "Sign-in, verification codes and session rules.",
    icon: ShieldCheck,
    sections: [
      {
        title: "Sign-up",
        fields: [
          { key: "auth.phone_requirement", label: "Phone number" },
          {
            key: "auth.require_email_verification",
            label: "Require email verification",
          },
          {
            key: "auth.allow_username_change",
            label: "Allow name and username changes",
            hint: "On: users can change their full name any time and their username once. Off: both are locked for everyone (admins can still edit a user from their page).",
          },
          {
            key: "auth.check_breached_passwords",
            label: "Check breached passwords",
          },
        ],
      },
      {
        title: "Sign-in and sessions",
        fields: [
          { key: "auth.login_max_attempts", label: "Login attempts" },
          {
            key: "auth.login_decay_minutes",
            label: "Lockout length",
            unit: "min",
          },
          {
            key: "auth.two_factor_ticket_ttl_seconds",
            label: "2FA window",
            unit: "sec",
          },
          { key: "auth.two_factor_max_attempts", label: "2FA attempts" },
          { key: "auth.token_ttl_days", label: "Session length", unit: "days" },
          {
            key: "auth.staff_token_ttl_hours",
            label: "Staff session length",
            unit: "hours",
          },
          {
            key: "auth.require_staff_2fa",
            label: "Require 2FA for staff",
            confirmOff:
              "Admins and assistants can use the console without two-factor, so a stolen password is enough to get in.",
          },
          {
            key: "auth.staff_alerts_to",
            label: "Staff alerts go to",
            hint: '"staff" = every admin and assistant, "admins" = admins only. Supplier balance alerts always go to admins only.',
          },
          { key: "auth.notify_new_login", label: "New login alert" },
        ],
      },
      {
        title: "Email codes",
        fields: [
          { key: "auth.code_ttl_minutes", label: "Code lifetime", unit: "min" },
          { key: "auth.code_max_attempts", label: "Code attempts" },
          {
            key: "auth.code_resend_cooldown_seconds",
            label: "Resend cooldown",
            unit: "sec",
          },
        ],
      },
    ],
  },
  {
    slug: "devapi",
    label: "Developer API",
    description: "Who can use the developer API and how fast.",
    icon: Code,
    sections: [
      {
        title: "Access",
        fields: [
          {
            key: "devapi.enabled",
            label: "API enabled",
            confirmOff:
              "Every developer token stops working until it is turned back on.",
          },
          {
            key: "devapi.rate_per_minute",
            label: "Rate limit",
            unit: "req/min",
          },
          { key: "devapi.max_tokens", label: "Maximum tokens" },
        ],
      },
      {
        title: "Requesting access",
        description:
          "API access is not sold. A customer funds their wallet to the minimum, asks, and an admin decides in API access. The minimum is checked when they ask and again when you approve.",
        fields: [
          {
            key: "devapi.request_enabled",
            label: "Requests open",
            hint: "Off hides the request form. Customers who already have access keep it.",
          },
          {
            key: "devapi.min_balance_usd",
            label: "Minimum wallet balance",
            unit: "USD",
            hint: "What a customer must hold to ask. 0 means no minimum.",
          },
          {
            key: "devapi.requires_approval",
            label: "Admin approves each request",
            hint: "Off grants access as soon as the balance is met.",
          },
        ],
      },
    ],
  },
  {
    slug: "mail",
    label: "Mail",
    description:
      "SMTP credentials, sender identity, email links and the welcome email.",
    icon: Mail,
    sections: [
      {
        title: "SMTP",
        fields: [
          { key: "mail.host", label: "Host" },
          { key: "mail.port", label: "Port" },
          { key: "mail.scheme", label: "Encryption" },
          { key: "mail.username", label: "Username" },
          { key: "mail.password", label: "Password" },
        ],
      },
      {
        title: "Sender",
        fields: [
          { key: "mail.from_address", label: "From address" },
          { key: "mail.from_name", label: "From name" },
        ],
      },
      {
        title: "Links in emails",
        description:
          "Where the buttons in emails lead. Logo, colours and support links come from Brand settings.",
        fields: [
          {
            key: "mail.app_url",
            label: "User app address",
            hint: "e.g. https://example.com. Empty uses the payment return address.",
          },
          {
            key: "mail.admin_url",
            label: "Admin console address",
            hint: "Adds “Open in admin” to team alerts. Empty leaves the button out.",
          },
        ],
      },
      {
        title: "Welcome",
        fields: [
          { key: "mail.send_welcome", label: "Email new customers a welcome" },
        ],
      },
      {
        title: "Announcements",
        fields: [
          {
            key: "mail.broadcast_batch_size",
            label: "People per batch (one batch a minute)",
          },
        ],
      },
    ],
  },
  {
    slug: "telegram",
    label: "Telegram",
    description:
      "Customer notifications and staff alerts through a Telegram bot.",
    icon: Send,
    sections: [
      {
        title: "Bot",
        fields: [
          { key: "telegram.bot_token", label: "Bot token" },
          { key: "telegram.bot_username", label: "Bot username" },
          { key: "telegram.webhook_token", label: "Webhook token" },
          { key: "telegram.admin_chat_id", label: "Admin chat ID" },
          {
            key: "telegram.link_code_minutes",
            label: "Link code lifetime",
            unit: "min",
          },
          { key: "telegram.base_url", label: "Bot API base URL" },
        ],
      },
    ],
  },
  {
    slug: "tracking",
    label: "Tracking & pixels",
    description:
      "Ad and analytics pixels on the customer site: Meta, TikTok, Google, Snapchat, X, Pinterest and custom code.",
    icon: Radar,
    sections: [
      {
        title: "Meta (Facebook & Instagram)",
        description:
          "One pixel covers both Facebook and Instagram ads. Sends PageView, CompleteRegistration, Purchase (wallet deposit, with the amount) and PlaceOrder (custom event).",
        fields: [
          { key: "tracking.meta_enabled", label: "Load the Meta Pixel" },
          { key: "tracking.meta_id", label: "Pixel ID" },
        ],
      },
      {
        title: "TikTok",
        description:
          "Sends page views, CompleteRegistration, CompletePayment (wallet deposit) and PlaceAnOrder.",
        fields: [
          { key: "tracking.tiktok_enabled", label: "Load the TikTok Pixel" },
          { key: "tracking.tiktok_id", label: "Pixel ID" },
        ],
      },
      {
        title: "Google Analytics 4",
        description:
          "Sends page views, sign_up, purchase (wallet deposit) and place_order.",
        fields: [
          { key: "tracking.ga4_enabled", label: "Load Google Analytics" },
          { key: "tracking.ga4_id", label: "Measurement ID" },
        ],
      },
      {
        title: "Google Ads",
        description:
          "Create one conversion action per event in Google Ads, then paste its label (the part after the “/” in send_to). An empty label sends nothing for that event.",
        fields: [
          { key: "tracking.google_ads_enabled", label: "Load the Google Ads tag" },
          { key: "tracking.google_ads_id", label: "Conversion ID" },
          { key: "tracking.google_ads_signup_label", label: "Sign-up label" },
          { key: "tracking.google_ads_deposit_label", label: "Deposit label" },
          { key: "tracking.google_ads_order_label", label: "Order label" },
        ],
      },
      {
        title: "Google Tag Manager",
        description:
          "For tags managed in GTM. The site pushes virtual_page_view, sign_up, purchase and place_order to the dataLayer for your triggers. Don't also add GA4 above if GTM already loads it, or visits count twice.",
        fields: [
          { key: "tracking.gtm_enabled", label: "Load Tag Manager" },
          { key: "tracking.gtm_id", label: "Container ID" },
        ],
      },
      {
        title: "Snapchat",
        description: "Sends PAGE_VIEW, SIGN_UP and PURCHASE (wallet deposit).",
        fields: [
          { key: "tracking.snapchat_enabled", label: "Load the Snap Pixel" },
          { key: "tracking.snapchat_id", label: "Pixel ID" },
        ],
      },
      {
        title: "X (Twitter)",
        description:
          "Page views need only the pixel ID. For conversions, create an event in X Events Manager and paste its event ID; an empty one sends nothing for that event.",
        fields: [
          { key: "tracking.x_enabled", label: "Load the X Pixel" },
          { key: "tracking.x_id", label: "Pixel ID" },
          { key: "tracking.x_signup_event_id", label: "Sign-up event ID" },
          { key: "tracking.x_deposit_event_id", label: "Deposit event ID" },
          { key: "tracking.x_order_event_id", label: "Order event ID" },
        ],
      },
      {
        title: "X Conversions API",
        description:
          "The server also sends sign-ups, deposits and orders to X, so X still counts them when an ad blocker or the browser's privacy settings stop the pixel. It uses the pixel ID and event IDs above; X counts each conversion once even when both send it. Customers are matched by their hashed email, the X ad they clicked and their IP address and browser.",
        fields: [
          {
            key: "tracking.x_conversions_enabled",
            label: "Send conversions from the server",
          },
          {
            key: "tracking.x_conversions_token",
            label: "Access token",
            hint: "In X Events Manager: Install Pixel → Conversions API → Generate access token. Treat it like a password.",
          },
        ],
        tool: "x-conversions-check",
      },
      {
        title: "Pinterest",
        description: "Sends page visits, signup and checkout (wallet deposit).",
        fields: [
          { key: "tracking.pinterest_enabled", label: "Load the Pinterest Tag" },
          { key: "tracking.pinterest_id", label: "Tag ID" },
        ],
      },
      {
        title: "Custom code",
        description:
          "For any other platform. This code runs in every visitor's browser on every page, so only paste code from the ad platform itself and never code someone sent you. It loads once per visit: page changes inside the site don't reload it.",
        fields: [
          { key: "tracking.custom_enabled", label: "Add the custom code" },
          {
            key: "tracking.custom_head_code",
            label: "Code for the <head>",
            control: "code",
            hint: "Most platforms' base code goes here. Up to 5,000 characters.",
          },
          {
            key: "tracking.custom_body_code",
            label: "Code for the end of <body>",
            control: "code",
            hint: "Only if the platform says to put it in the body. Up to 5,000 characters.",
          },
        ],
      },
    ],
  },
  {
    slug: "import",
    label: "User import",
    description: "Defaults for importing customers from the old site.",
    icon: Upload,
    sections: [
      {
        title: "Defaults",
        description:
          "The import itself is on the User import page (System → User import), where these can be changed for each import.",
        fields: [
          {
            key: "import.bitrahq_ngn_per_usd",
            label: "Naira rate",
            unit: "₦ per $1",
            hint: "Used to convert imported balances. Leave empty to use today's NGN deposit rate.",
          },
          {
            key: "import.bitrahq_min_balance_ngn",
            label: "Smallest balance carried over",
            unit: "₦",
          },
        ],
      },
      {
        title: "Old sales",
        description:
          "The old site's sales appear in Profit analysis and on the dashboard.",
        fields: [
          {
            key: "import.bitrahq_report_ngn_per_usd",
            label: "Rate for dollar figures",
            unit: "₦ per $1",
            hint: "The old site's own report used 1650. Naira figures stay as recorded.",
          },
        ],
      },
    ],
  },
]

export const groupLayout = (slug: string) =>
  SETTINGS_LAYOUT.find((g) => g.slug === slug)

/** "support_whatsapp" -> "Support whatsapp", for keys the layout doesn't know. */
export const labelFromName = (name: string) => {
  const text = name.replace(/[_.]+/g, " ").trim()
  return text.charAt(0).toUpperCase() + text.slice(1)
}
