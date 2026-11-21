import * as React from "react"
import { Link } from "react-router-dom"
import { BellOff, CheckCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, Card } from "@/components/ui/kit"
import { EmptyState, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { humanize } from "@/data/common"
import { NOTIFICATIONS } from "@/data/dashboard"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const TONE_DOT = {
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
} as const

export function NotificationsPage() {
  usePageTitle("Notifications")
  const toast = useToast()
  const [items, setItems] = React.useState(NOTIFICATIONS)
  const [onlyUnread, setOnlyUnread] = React.useState(false)
  const unread = items.filter((n) => n.unread).length
  const visible = items.filter((n) => !onlyUnread || n.unread)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Alerts for staff: low supplier balances, orders and deposits that need review, and new tickets."
        actions={
          <>
            <Button variant="outline" onClick={() => setOnlyUnread((o) => !o)}>
              {onlyUnread ? "Show all" : `Unread only (${unread})`}
            </Button>
            <Button
              disabled={unread === 0}
              onClick={() => {
                setItems((l) => l.map((n) => ({ ...n, unread: false })))
                toast.success(
                  "All caught up",
                  "Every notification is marked as read."
                )
              }}
            >
              <CheckCheck /> Mark all read
            </Button>
          </>
        }
      />
      <Card className="overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title="Nothing to show"
            description="You are all caught up."
          />
        ) : (
          <ul className="divide-y">
            {visible.map((n) => (
              <li key={n.id} className={cn(n.unread && "bg-primary/5")}>
                <Link
                  to={n.to ?? "/"}
                  onClick={() =>
                    setItems((l) =>
                      l.map((x) =>
                        x.id === n.id ? { ...x, unread: false } : x
                      )
                    )
                  }
                  className="flex gap-4 px-5 py-4 transition-colors hover:bg-muted/40"
                >
                  <span
                    className={cn(
                      "mt-2 size-2 shrink-0 rounded-full",
                      TONE_DOT[n.tone]
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">{n.title}</p>
                      <Badge>{humanize(n.event)}</Badge>
                      {n.unread && <Badge tone="brand">New</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {n.body}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {n.time}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
