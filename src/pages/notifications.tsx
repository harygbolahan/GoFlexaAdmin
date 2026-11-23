import * as React from "react"
import { Link } from "react-router-dom"
import { BellOff, CheckCheck, Loader2, Settings2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Badge, Card } from "@/components/ui/kit"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { humanize } from "@/data/common"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import {
  announceNotificationsChange,
  listNotifications,
  markNotificationsRead,
  notificationLink,
  notificationTone,
  type StaffNotification,
} from "@/lib/api/notifications"
import { fullDateTime, num, timeAgo } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const PER_PAGE = 25

const TONE_DOT = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const

export function NotificationsPage() {
  usePageTitle("Notifications")
  const toast = useToast()
  const [onlyUnread, setOnlyUnread] = React.useState(false)
  const [page, setPage] = React.useState(1)
  const [items, setItems] = React.useState<StaffNotification[] | null>(null)
  const [meta, setMeta] = React.useState<(PageMeta & { unread?: number }) | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [reloadKey, setReloadKey] = React.useState(0)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listNotifications({ unread: onlyUnread, page, per_page: PER_PAGE }, ctrl.signal)
      .then((res) => {
        setItems(res.data)
        setMeta(res.meta as PageMeta & { unread?: number })
        setError(null)
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setError(errorMessage(err, "Couldn't load notifications."))
      })
    return () => ctrl.abort()
  }, [onlyUnread, page, reloadKey])

  // Pick up new alerts while the page is open.
  React.useEffect(() => {
    const id = window.setInterval(() => setReloadKey((k) => k + 1), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const unread = meta?.unread ?? 0
  const lastPage = meta?.last_page ?? 1

  const markRead = (n: StaffNotification) => {
    if (n.read_at) return
    setItems((list) =>
      list?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? null
    )
    markNotificationsRead([n.id])
      .then(({ unread }) => {
        setMeta((m) => (m ? { ...m, unread } : m))
        announceNotificationsChange()
      })
      .catch(() => {})
  }

  const markAllRead = async () => {
    setBusy(true)
    try {
      await markNotificationsRead()
      announceNotificationsChange()
      setPage(1)
      setReloadKey((k) => k + 1)
      toast.success("All caught up", "Every notification is marked as read.")
    } catch (err) {
      toast.error("Couldn't mark them read", errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Your alerts: orders and deposits that need review, new tickets and warranty claims, and (for admins) low supplier balances."
        actions={
          <>
            <Link to="/profile#notifications" className={buttonVariants({ variant: "ghost" })}>
              <Settings2 /> Preferences
            </Link>
            <Button
              variant="outline"
              onClick={() => {
                setOnlyUnread((o) => !o)
                setPage(1)
              }}
            >
              {onlyUnread ? "Show all" : `Unread only (${num(unread)})`}
            </Button>
            <Button disabled={unread === 0 || busy} onClick={markAllRead}>
              {busy ? <Loader2 className="animate-spin" /> : <CheckCheck />} Mark all read
            </Button>
          </>
        }
      />

      {error && (
        <Notice tone="danger" title="Couldn't load notifications">
          {error}
        </Notice>
      )}

      <Card className="overflow-hidden">
        {items === null ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title={onlyUnread ? "Nothing unread" : "No notifications yet"}
            description={
              onlyUnread
                ? "You are all caught up."
                : "Alerts for things that need staff attention will show up here."
            }
          />
        ) : (
          <ul className="divide-y">
            {items.map((n) => {
              const to = notificationLink(n)
              const body = (
                <>
                  <span
                    className={cn(
                      "mt-2 size-2 shrink-0 rounded-full",
                      TONE_DOT[notificationTone(n)]
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{n.title}</p>
                      <Badge>{humanize(n.event)}</Badge>
                      {!n.read_at && <Badge tone="brand">New</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] whitespace-pre-line text-muted-foreground">
                      {n.body}
                    </p>
                  </div>
                  <span
                    className="shrink-0 text-xs text-muted-foreground"
                    title={fullDateTime(n.created_at)}
                  >
                    {timeAgo(n.created_at)}
                  </span>
                </>
              )
              const cls = cn(
                "flex w-full gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/40",
                !n.read_at && "bg-primary/5"
              )
              return (
                <li key={n.id}>
                  {to ? (
                    <Link to={to} onClick={() => markRead(n)} className={cls}>
                      {body}
                    </Link>
                  ) : (
                    <button type="button" onClick={() => markRead(n)} className={cls}>
                      {body}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {lastPage > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            Page {page} of {lastPage}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={page >= lastPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
