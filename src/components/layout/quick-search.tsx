import * as React from "react"
import { useNavigate } from "react-router-dom"
import {
  Banknote,
  CornerDownLeft,
  LifeBuoy,
  Loader2,
  Search,
  ShoppingCart,
  User,
  type LucideIcon,
} from "lucide-react"
import { useAuth } from "@/auth/auth"
import { NAV_GROUPS } from "@/components/layout/nav"
import { StatusBadge } from "@/components/ui/status"
import { searchConsole, type SearchResults } from "@/lib/api/search"
import { orderNumber } from "@/lib/api/orders"
import { money } from "@/lib/format"
import { cn } from "@/lib/utils"

interface Hit {
  key: string
  group: string
  icon: LucideIcon
  title: string
  detail?: string
  status?: string
  to: string
}

const MIN_CHARS = 2

/** Pages anyone can jump to by name, besides the sidebar ones. */
const EXTRA_PAGES: { label: string; to: string; adminOnly?: boolean }[] = [
  { label: "Profile", to: "/profile" },
  { label: "Notifications", to: "/notifications" },
  { label: "Webhook log", to: "/deposits/webhooks", adminOnly: true },
  { label: "Data networks", to: "/data/networks", adminOnly: true },
  { label: "Data network IDs", to: "/data/mappings", adminOnly: true },
  { label: "Airtime", to: "/data/airtime", adminOnly: true },
  { label: "VTU endpoints", to: "/data/endpoints", adminOnly: true },
  { label: "Boosting services", to: "/boosting/services", adminOnly: true },
  { label: "Account categories", to: "/accounts/categories", adminOnly: true },
  { label: "Price overrides", to: "/pricing/overrides", adminOnly: true },
  { label: "FX rates", to: "/pricing/fx-rates", adminOnly: true },
]

const fmt = (m: { amount: string; currency: string }) =>
  money(Number(m.amount), m.currency)

function toHits(results: SearchResults): Hit[] {
  const who = (u: { username: string } | null) => (u ? `@${u.username}` : "")
  return [
    ...results.users.map((u) => ({
      key: `u${u.id}`,
      group: "Customers",
      icon: User,
      title: u.full_name || `@${u.username}`,
      detail: `@${u.username} · ${u.email}${u.role !== "user" ? ` · ${u.role}` : ""}${u.deleted ? " · deleted" : ""}`,
      status: u.status === "active" ? undefined : u.status,
      to: `/users/${u.id}`,
    })),
    ...results.orders.map((o) => ({
      key: `o${o.uuid}`,
      group: "Orders",
      icon: ShoppingCart,
      title: `#${orderNumber(o.uuid)} · ${o.description}`,
      detail: `${who(o.user)} · ${fmt(o.total_price)}`,
      status: o.status,
      to: `/orders/${o.uuid}`,
    })),
    ...results.deposits.map((d) => ({
      key: `d${d.id}`,
      group: "Deposits",
      icon: Banknote,
      title: `Deposit #${orderNumber(d.uuid)} · ${fmt(d.requested_amount)}`,
      detail: `${who(d.user)} · ${d.gateway}`,
      status: d.status,
      to: `/deposits/${d.id}`,
    })),
    ...results.tickets.map((t) => ({
      key: `t${t.uuid}`,
      group: "Support tickets",
      icon: LifeBuoy,
      title: t.subject,
      detail: who(t.user),
      status: t.status,
      to: `/support/${t.uuid}`,
    })),
  ]
}

/**
 * The top bar's quick jump: type to find pages by name and customers,
 * orders, deposits and tickets by anything their lists search on. "/" or
 * Ctrl/⌘+K focuses it; arrows move, Enter opens, Esc closes. Enter with
 * nothing picked searches the orders list.
 */
export function QuickSearch() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = user?.role === "admin"
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(0)
  const [results, setResults] = React.useState<SearchResults | null>(null)
  const [loadedFor, setLoadedFor] = React.useState("")
  const term = query.trim()

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing =
        /input|textarea|select/i.test(el.tagName) || el.isContentEditable
      if (
        (e.key === "k" && (e.ctrlKey || e.metaKey)) ||
        (e.key === "/" && !typing)
      ) {
        e.preventDefault()
        inputRef.current?.focus()
        inputRef.current?.select()
        setOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  React.useEffect(() => {
    if (term.length < MIN_CHARS) return
    const ctrl = new AbortController()
    const id = window.setTimeout(() => {
      searchConsole(term, ctrl.signal)
        .then((r) => {
          setResults(r)
          setLoadedFor(term)
        })
        .catch(() => {})
    }, 200)
    return () => {
      window.clearTimeout(id)
      ctrl.abort()
    }
  }, [term])

  const pages: Hit[] = React.useMemo(() => {
    if (!term) return []
    const needle = term.toLowerCase()
    const items = [
      ...NAV_GROUPS.flatMap((g) => g.items),
      ...EXTRA_PAGES.map((p) => ({ ...p, icon: Search })),
    ]
    return items
      .filter(
        (i) =>
          (isAdmin || !i.adminOnly) && i.label.toLowerCase().includes(needle)
      )
      .slice(0, 5)
      .map((i) => ({
        key: `p${i.to}`,
        group: "Go to page",
        icon: i.icon,
        title: i.label,
        to: i.to,
      }))
  }, [term, isAdmin])

  const records = term.length >= MIN_CHARS && results ? toHits(results) : []
  const hits = [...pages, ...records]
  const loading = term.length >= MIN_CHARS && loadedFor !== term
  const safeActive = Math.min(active, Math.max(0, hits.length - 1))

  const go = (to: string) => {
    setOpen(false)
    setQuery("")
    setResults(null)
    setLoadedFor("")
    inputRef.current?.blur()
    navigate(to)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, hits.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      const hit = hits[safeActive]
      if (hit) go(hit.to)
      else if (term) go(`/orders?q=${encodeURIComponent(term)}`)
    } else if (e.key === "Escape") {
      setOpen(false)
      inputRef.current?.blur()
    }
  }

  const showPanel = open && term.length > 0
  let lastGroup = ""

  return (
    <div className="relative max-w-md flex-1">
      <div role="search" className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder="Search customers, orders, deposits, pages…"
          aria-label="Search the console"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="quick-search-results"
          aria-autocomplete="list"
          className="h-10 w-full rounded-full border border-input bg-card pr-16 pl-9 text-sm transition-colors outline-none placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/25"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border bg-muted px-1.5 text-[11px] text-muted-foreground sm:block">
          Ctrl K
        </kbd>
      </div>

      {showPanel && (
        <div
          id="quick-search-results"
          role="listbox"
          className="absolute top-12 right-0 left-0 z-50 max-h-[70vh] overflow-y-auto rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl shadow-black/10 sm:-right-24 dark:shadow-black/40"
        >
          {hits.map((hit, i) => {
            const header = hit.group !== lastGroup
            lastGroup = hit.group
            const Icon = hit.icon
            return (
              <React.Fragment key={hit.key}>
                {header && (
                  <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {hit.group}
                  </p>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === safeActive}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(hit.to)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm",
                    i === safeActive && "bg-accent text-accent-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {hit.title}
                    </span>
                    {hit.detail && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {hit.detail}
                      </span>
                    )}
                  </span>
                  {hit.status && <StatusBadge status={hit.status} />}
                  {i === safeActive && (
                    <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </button>
              </React.Fragment>
            )
          })}

          {loading && (
            <p className="flex items-center gap-2 px-2.5 py-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Searching…
            </p>
          )}
          {!loading && hits.length === 0 && (
            <p className="px-2.5 py-3 text-sm text-muted-foreground">
              {term.length < MIN_CHARS
                ? "Keep typing…"
                : "Nothing found. Press Enter to search orders."}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
