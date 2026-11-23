import * as React from "react"
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  Bell,
  Loader2,
  LogOut,
  Menu as MenuIcon,
  Moon,
  Search,
  ScrollText,
  ShieldCheck,
  Sun,
  UserCog,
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
import { Badge } from "@/components/ui/kit"
import { Avatar } from "@/components/ui/page"
import { useAuth } from "@/auth/auth"
import { isNavActive, NAV_GROUPS } from "@/components/layout/nav"
import { errorMessage } from "@/lib/api/client"
import {
  announceNotificationsChange,
  markNotificationsRead,
  notificationLink,
  notificationTone,
  useNotificationFeed,
  type StaffNotification,
} from "@/lib/api/notifications"
import { timeAgo } from "@/lib/format"
import { useReplacementStats } from "@/lib/api/replacements"
import { useTicketStats } from "@/lib/api/support"
import { cn } from "@/lib/utils"

export function AdminLayout() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const [navOpen, setNavOpen] = React.useState(false)
  const [lastPath, setLastPath] = React.useState(pathname)

  // Every route is its own page: close the mobile menu and start at the top.
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setNavOpen(false)
  }
  React.useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  React.useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNavOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [navOpen])

  const isAdmin = user?.role === "admin"
  const supportStats = useTicketStats()
  const replacementStats = useReplacementStats()
  const badges: Record<
    "support" | "replacements",
    { count: number; label: string }
  > = {
    support: {
      count: supportStats?.needs_reply ?? 0,
      label: "tickets need a reply",
    },
    replacements: {
      count: replacementStats?.waiting ?? 0,
      label: "warranty claims are waiting",
    },
  }

  return (
    <div className="min-h-svh">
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
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link to="/" aria-label="GoFlexa Admin home">
            <BrandLogo variant="dark" className="h-8" />
          </Link>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
            className="flex size-8 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent lg:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav
          aria-label="Admin sections"
          className="flex-1 scrollbar-thin space-y-3 overflow-y-auto px-3 pt-1 pb-3"
        >
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter((i) => isAdmin || !i.adminOnly)
            if (items.length === 0) return null
            return (
              <div key={group.title}>
                <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-sidebar-foreground/45 uppercase">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const active = isNavActive(item, pathname)
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/60",
                          active
                            ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm shadow-primary/30"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                      >
                        <item.icon className="size-[18px] shrink-0" />
                        <span className="min-w-0 flex-1 truncate">
                          {item.label}
                        </span>
                        {item.badge && badges[item.badge].count > 0 && (
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums",
                              active
                                ? "bg-sidebar-primary-foreground/20"
                                : "bg-primary text-primary-foreground"
                            )}
                            aria-label={`${badges[item.badge].count} ${badges[item.badge].label}`}
                          >
                            {badges[item.badge].count > 99
                              ? "99+"
                              : badges[item.badge].count}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        <div className="m-3 mt-0 shrink-0 rounded-xl border border-sidebar-border bg-sidebar-accent/50 px-3 py-2.5">
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <ShieldCheck className="size-4 text-success" />
            Demo data
          </div>
          <p className="mt-0.5 text-xs leading-4 text-sidebar-foreground/55">
            Sample records. Nothing is saved.
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <Topbar onMenu={() => setNavOpen(true)} />
        <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
          GoFlexa Admin · demo build
        </footer>
      </div>
    </div>
  )
}

/* -------------------------------- Topbar ---------------------------------- */

function Topbar({ onMenu }: { onMenu: () => void }) {
  const navigate = useNavigate()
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
          const q = query.trim()
          navigate(q ? `/orders?q=${encodeURIComponent(q)}` : "/orders")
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
  const { items, unread } = useNotificationFeed(5)

  const markAllRead = async () => {
    try {
      await markNotificationsRead()
      announceNotificationsChange()
      toast.success("All caught up", "Every notification is marked as read.")
    } catch (err) {
      toast.error("Couldn't mark them read", errorMessage(err))
    }
  }

  const open = (n: StaffNotification) => {
    if (n.read_at) return
    markNotificationsRead([n.id])
      .then(announceNotificationsChange)
      .catch(() => {})
  }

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
            <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
              {unread > 99 ? "99+" : unread}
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
          onClick={markAllRead}
          className="text-xs font-medium text-primary hover:underline disabled:pointer-events-none disabled:opacity-40"
        >
          Mark all read
        </button>
      </div>
      {items === null ? (
        <div className="flex justify-center py-8">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : items.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">
          No notifications yet.
        </p>
      ) : (
        <ul className="max-h-80 scrollbar-thin divide-y overflow-y-auto">
          {items.map((n) => (
            <li key={n.id}>
              <Link
                to={notificationLink(n) ?? "/notifications"}
                onClick={() => open(n)}
                className={cn(
                  "flex gap-3 px-4 py-3 transition-colors hover:bg-muted/50",
                  !n.read_at && "bg-primary/5"
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    TONE_DOT[notificationTone(n)]
                  )}
                />
                <div className="min-w-0">
                  <p className="text-[13px] leading-5 font-semibold">{n.title}</p>
                  <p className="line-clamp-2 text-[13px] leading-[18px] text-muted-foreground">
                    {n.body}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground/80">
                    {timeAgo(n.created_at)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/notifications"
        className="block border-t px-4 py-2.5 text-center text-[13px] font-medium text-primary hover:bg-muted/50"
      >
        View all notifications
      </Link>
    </Popover>
  )
}

function AccountMenu() {
  const { user, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()

  if (!user) return null

  const handleSignOut = async () => {
    const ok = await confirm({
      title: "Sign out of GoFlexa Admin?",
      description: "You will need to sign in again to manage orders and users.",
      confirmLabel: "Sign out",
    })
    if (!ok) return
    await signOut()
    navigate("/login", { replace: true })
    toast.info("Signed out", "See you soon.")
  }

  return (
    <DropdownMenu
      triggerLabel="Account menu"
      triggerClassName="ml-1 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      trigger={
        <Avatar
          name={user.name}
          className="bg-primary text-primary-foreground dark:bg-primary dark:text-primary-foreground"
        />
      }
    >
      <div className="px-2.5 pt-1.5 pb-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold">{user.name}</p>
          <Badge tone={isAdmin ? "brand" : "info"}>
            {isAdmin ? "Admin" : "Assistant"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">{user.email}</p>
      </div>
      <MenuSeparator />
      <MenuItem icon={UserCog} onClick={() => navigate("/profile")}>
        My profile
      </MenuItem>
      {isAdmin && (
        <MenuItem icon={ScrollText} onClick={() => navigate("/audit-logs")}>
          Audit log
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem icon={LogOut} danger onClick={handleSignOut}>
        Sign out
      </MenuItem>
    </DropdownMenu>
  )
}
