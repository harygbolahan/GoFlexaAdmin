import * as React from "react"
import {
  Bell,
  BellRing,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Search,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  UserCog,
  Users,
  X,
} from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { Button, buttonVariants } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"
import { useToast } from "@/components/ui/toast"
import { useConfirm } from "@/components/ui/modal"
import {
  DropdownMenu,
  MenuItem,
  MenuSeparator,
  Popover,
} from "@/components/ui/kit"
import { NOTIFICATIONS } from "@/data/mock"
import { initials } from "@/lib/format"
import { cn } from "@/lib/utils"

export const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "users", label: "Users", icon: Users },
  { id: "pricing", label: "Pricing & settings", icon: SlidersHorizontal },
  { id: "lab", label: "Notifications & dialogs", icon: BellRing },
] as const

const ADMIN = { name: "Mubarak Oyekanmi", email: "admin@goflexa.co" }

export function AdminShell({
  onSearch,
  children,
}: {
  onSearch: (query: string) => void
  children: React.ReactNode
}) {
  const [navOpen, setNavOpen] = React.useState(false)
  const [active, setActive] = React.useState<string>(NAV[0].id)

  // Highlight the sidebar item for the section currently in view.
  React.useEffect(() => {
    const sections = NAV.map((n) => document.getElementById(n.id)).filter(
      (el): el is HTMLElement => el !== null
    )
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length) {
          visible.sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
          )
          setActive(visible[0].target.id)
        }
      },
      { rootMargin: "-20% 0px -65% 0px" }
    )
    sections.forEach((s) => observer.observe(s))
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNavOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [navOpen])

  return (
    <div className="min-h-svh">
      {/* Sidebar */}
      {navOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 ease-out",
          navOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <a href="#overview" aria-label="GoFlexa Admin home">
            <BrandLogo variant="dark" className="h-8" />
          </a>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
            className="flex size-8 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent lg:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="px-5 pt-3 pb-2 text-[11px] font-semibold tracking-wider text-sidebar-foreground/45 uppercase">
          Admin console
        </p>
        <nav
          aria-label="Sections"
          className="flex-1 space-y-0.5 overflow-y-auto px-3"
        >
          {NAV.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={() => {
                setActive(id)
                setNavOpen(false)
              }}
              aria-current={active === id ? "true" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60",
                active === id
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm shadow-primary/30"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <Icon className="size-[18px] shrink-0" />
              {label}
            </a>
          ))}
        </nav>

        <div className="m-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3.5">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <ShieldCheck className="size-4 text-success" />
            Demo data
          </div>
          <p className="mt-1 text-xs leading-4 text-sidebar-foreground/55">
            This page shows sample records. Connect it to the GoFlexa backend
            API for live data.
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <Topbar onMenu={() => setNavOpen(true)} onSearch={onSearch} />
        <main className="mx-auto w-full max-w-7xl space-y-10 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
        <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
          GoFlexa Admin · sample page
        </footer>
      </div>
    </div>
  )
}

/* -------------------------------- Topbar ---------------------------------- */

function Topbar({
  onMenu,
  onSearch,
}: {
  onMenu: () => void
  onSearch: (q: string) => void
}) {
  const [query, setQuery] = React.useState("")
  const inputRef = React.useRef<HTMLInputElement>(null)

  // "/" focuses search, like most admin consoles.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (
        e.key === "/" &&
        !/input|textarea|select/i.test(el.tagName) &&
        !el.isContentEditable
      ) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open menu"
        className="lg:hidden"
        onClick={onMenu}
      >
        <MenuIcon />
      </Button>

      <form
        role="search"
        className="relative max-w-md flex-1"
        onSubmit={(e) => {
          e.preventDefault()
          onSearch(query.trim())
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search orders, customers…"
          aria-label="Search orders and customers"
          className="h-10 w-full rounded-full border border-input bg-card pr-10 pl-9 text-sm transition-colors outline-none placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/25"
        />
        <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border bg-muted px-1.5 text-[11px] text-muted-foreground sm:block">
          /
        </kbd>
      </form>

      <div className="ml-auto flex items-center gap-1.5">
        <ThemeToggle />
        <NotificationsMenu />
        <AccountMenu />
      </div>
    </header>
  )
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const toggle = () => {
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches
    const isDark = theme === "dark" || (theme === "system" && systemDark)
    setTheme(isDark ? "light" : "dark")
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle dark mode"
      onClick={toggle}
    >
      <Moon className="dark:hidden" />
      <Sun className="hidden dark:block" />
    </Button>
  )
}

const TONE_DOT = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const

function NotificationsMenu() {
  const toast = useToast()
  const [items, setItems] = React.useState(NOTIFICATIONS)
  const unread = items.filter((n) => n.unread).length

  return (
    <Popover
      triggerLabel={`Notifications, ${unread} unread`}
      triggerClassName={cn(
        buttonVariants({ variant: "ghost", size: "icon" }),
        "relative"
      )}
      popupClassName="w-[min(360px,calc(100vw-2rem))]"
      trigger={
        <>
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
              {unread}
            </span>
          )}
        </>
      }
    >
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h3 className="font-heading text-sm font-semibold">Notifications</h3>
        <button
          type="button"
          disabled={unread === 0}
          onClick={() => {
            setItems((l) => l.map((n) => ({ ...n, unread: false })))
            toast.success(
              "All caught up",
              "Every notification is marked as read."
            )
          }}
          className="text-xs font-medium text-primary hover:underline disabled:pointer-events-none disabled:opacity-40"
        >
          Mark all read
        </button>
      </div>
      <ul className="max-h-80 scrollbar-thin divide-y overflow-y-auto">
        {items.map((n) => (
          <li
            key={n.id}
            className={cn("flex gap-3 px-4 py-3", n.unread && "bg-primary/5")}
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                TONE_DOT[n.tone]
              )}
            />
            <div className="min-w-0">
              <p className="text-[13px] leading-5 font-semibold">{n.title}</p>
              <p className="text-[13px] leading-[18px] text-muted-foreground">
                {n.body}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground/80">
                {n.time}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Popover>
  )
}

function AccountMenu() {
  const toast = useToast()
  const confirm = useConfirm()

  const signOut = async () => {
    const ok = await confirm({
      title: "Sign out of GoFlexa Admin?",
      description: "You will need to sign in again to manage orders and users.",
      confirmLabel: "Sign out",
    })
    if (ok)
      toast.info("Signed out", "This is a demo, so nothing actually changed.")
  }

  return (
    <DropdownMenu
      triggerLabel="Account menu"
      triggerClassName="ml-1 flex size-9 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      trigger={initials(ADMIN.name)}
    >
      <div className="px-2.5 pt-1.5 pb-2">
        <p className="text-sm font-semibold">{ADMIN.name}</p>
        <p className="text-xs text-muted-foreground">{ADMIN.email}</p>
      </div>
      <MenuSeparator />
      <MenuItem
        icon={UserCog}
        onClick={() =>
          toast.info("Profile", "Profile settings are not part of this sample.")
        }
      >
        My profile
      </MenuItem>
      <MenuItem
        icon={ShieldCheck}
        onClick={() =>
          toast.info("Audit log", "Every admin action will be listed here.")
        }
      >
        Audit log
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={LogOut} danger onClick={signOut}>
        Sign out
      </MenuItem>
    </DropdownMenu>
  )
}
