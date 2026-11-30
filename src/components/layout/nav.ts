import {
  ArrowLeftRight,
  Banknote,
  ChartColumn,
  GalleryHorizontal,
  Code2,
  GraduationCap,
  Hash,
  Mail,
  Megaphone,
  TrendingUp,
  KeyRound,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Percent,
  Plug,
  Radar,
  RefreshCcw,
  Rocket,
  ScrollText,
  Settings,
  ShoppingCart,
  Smartphone,
  Upload,
  Users,
  Wallet,
  Wifi,
} from "lucide-react"

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Highlight this item while the URL starts with any of these. */
  match?: string[]
  /** …but not while it starts with any of these (they have their own item). */
  except?: string[]
  /** Needs the backend's `admin` role (assistants can't open it). */
  adminOnly?: boolean
  /** A live count shown next to the label. */
  badge?: "support" | "replacements" | "api_access"
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      {
        to: "/reports/profit",
        label: "Profit analysis",
        icon: TrendingUp,
        adminOnly: true,
      },
      {
        to: "/reports/users",
        label: "Users & visitors",
        icon: ChartColumn,
        adminOnly: true,
      },
    ],
  },
  {
    title: "Sales",
    items: [
      { to: "/orders", label: "Orders", icon: ShoppingCart },
      { to: "/ledger", label: "Transactions", icon: ArrowLeftRight },
      { to: "/deposits", label: "Deposits", icon: Banknote },
      { to: "/wallets", label: "Wallets", icon: Wallet },
    ],
  },
  {
    title: "Customers",
    items: [
      { to: "/users", label: "Users", icon: Users },
      {
        to: "/support",
        label: "Support tickets",
        icon: LifeBuoy,
        badge: "support",
      },
      {
        to: "/accounts/replacements",
        label: "Replacements",
        icon: RefreshCcw,
        badge: "replacements",
      },
      {
        to: "/api-access",
        label: "API access",
        icon: Code2,
        adminOnly: true,
        badge: "api_access",
      },
      {
        to: "/announcements",
        label: "Announcements",
        icon: Megaphone,
        adminOnly: true,
      },
    ],
  },
  {
    title: "Catalogue",
    items: [
      { to: "/providers", label: "Suppliers", icon: Plug, adminOnly: true },
      { to: "/numbers", label: "Numbers", icon: Hash, adminOnly: true },
      {
        to: "/boosting/panels",
        label: "Boosting",
        icon: Rocket,
        match: ["/boosting"],
        adminOnly: true,
      },
      {
        to: "/data/plans",
        label: "Data & airtime",
        icon: Wifi,
        match: ["/data"],
        adminOnly: true,
      },
      {
        to: "/esim/packages",
        label: "eSIM",
        icon: Smartphone,
        match: ["/esim"],
        adminOnly: true,
      },
      {
        to: "/accounts/listings",
        label: "Verified Social Media Accounts",
        icon: KeyRound,
        match: [
          "/accounts/listings",
          "/accounts/categories",
          "/accounts/category-mappings",
        ],
        adminOnly: true,
      },
    ],
  },
  {
    title: "Pricing",
    items: [
      {
        to: "/pricing/markups",
        label: "Pricing",
        icon: Percent,
        match: ["/pricing"],
        adminOnly: true,
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        to: "/settings",
        label: "Settings",
        icon: Settings,
        match: ["/settings"],
        except: ["/settings/tracking"],
        adminOnly: true,
      },
      {
        to: "/settings/tracking",
        label: "Tracking & pixels",
        icon: Radar,
        adminOnly: true,
      },
      {
        to: "/imports",
        label: "User import",
        icon: Upload,
        adminOnly: true,
      },
      {
        to: "/banners",
        label: "Banners",
        icon: GalleryHorizontal,
        adminOnly: true,
      },
      {
        to: "/email-templates",
        label: "Email templates",
        icon: Mail,
        adminOnly: true,
      },
      {
        to: "/tutorials",
        label: "Tutorials",
        icon: GraduationCap,
        adminOnly: true,
      },
      {
        to: "/queues",
        label: "Queues",
        icon: Layers,
        adminOnly: true,
      },
      {
        to: "/audit-logs",
        label: "Audit log",
        icon: ScrollText,
        adminOnly: true,
      },
    ],
  },
]

export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.to === "/") return pathname === "/"
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`)
  if (item.except?.some(under)) return false
  return (item.match ?? [item.to]).some(under)
}
