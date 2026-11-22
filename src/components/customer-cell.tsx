import { Link } from "react-router-dom"
import { Badge } from "@/components/ui/kit"
import { Avatar } from "@/components/ui/page"
import type { OrderUserSummary } from "@/lib/api/orders"

/** The customer on a list row (orders, deposits, wallets), linking to them. */
export function CustomerCell({
  user,
  userId,
}: {
  user?: OrderUserSummary | null
  userId: number
}) {
  if (!user)
    return <span className="text-muted-foreground">User #{userId}</span>
  return (
    <Link
      to={`/users/${user.id}`}
      className="group flex min-w-0 items-center gap-3"
    >
      <Avatar name={user.full_name || user.username} />
      <div className="min-w-0">
        <p className="truncate font-medium group-hover:text-primary">
          {user.full_name || `@${user.username}`}
          {user.deleted && (
            <Badge tone="danger" className="ml-2">
              Deleted
            </Badge>
          )}
        </p>
        <p className="max-w-56 truncate text-xs text-muted-foreground">
          @{user.username} · {user.email}
        </p>
      </div>
    </Link>
  )
}
