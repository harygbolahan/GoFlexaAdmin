import * as React from "react"
import { Link, NavLink } from "react-router-dom"
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Info,
  type LucideIcon,
} from "lucide-react"
import { Card, CardHeader } from "@/components/ui/kit"
import { Button } from "@/components/ui/button"
import { userById } from "@/data/users"
import { useCopy } from "@/lib/hooks"
import { initials } from "@/lib/format"
import { cn } from "@/lib/utils"

/* Page-level building blocks shared by every admin screen. */

export function PageHeader({
  title,
  description,
  actions,
  back,
  meta,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  /** Link back to the list this detail page belongs to. */
  back?: { to: string; label: string }
  /** Badges shown next to the title. */
  meta?: React.ReactNode
}) {
  return (
    <header className="space-y-3">
      {back && (
        <Link
          to={back.to}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="font-heading text-2xl font-semibold">{title}</h1>
            {meta}
          </div>
          {description && (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </header>
  )
}

/** Route-based tabs. Each tab is its own page. */
export function SubNav({
  items,
  className,
}: {
  items: { to: string; label: string; end?: boolean; badge?: React.ReactNode }[]
  className?: string
}) {
  return (
    <nav
      aria-label="Section pages"
      className={cn(
        "-mt-2 flex scrollbar-thin gap-1 overflow-x-auto border-b",
        className
      )}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:bg-muted",
              isActive
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )
          }
        >
          {item.label}
          {item.badge}
        </NavLink>
      ))}
    </nav>
  )
}

/** Card with a header and an optional body. */
export function SectionCard({
  title,
  description,
  action,
  className,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
  children?: React.ReactNode
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} action={action} />
      {children && <div className="px-5 pb-5">{children}</div>}
    </Card>
  )
}

/** Label / value rows. */
export function DetailList({
  items,
  className,
}: {
  items: [React.ReactNode, React.ReactNode][]
  className?: string
}) {
  return (
    <dl className={cn("divide-y", className)}>
      {items.map(([label, value], i) => (
        <div
          key={i}
          className="flex items-start justify-between gap-6 py-2.5 text-sm first:pt-0 last:pb-0"
        >
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-right break-words">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="font-heading font-semibold">{title}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      )}
      {action}
    </div>
  )
}

const NOTICE_TONES = {
  info: "border-info/30 bg-info/8 text-foreground [&>svg]:text-info",
  warning:
    "border-warning/35 bg-warning/10 text-foreground [&>svg]:text-warning",
  danger:
    "border-destructive/30 bg-destructive/8 text-foreground [&>svg]:text-destructive",
} as const

/** Inline callout. */
export function Notice({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof NOTICE_TONES
  title?: string
  children?: React.ReactNode
  className?: string
}) {
  const Icon = tone === "info" ? Info : AlertTriangle
  return (
    <div
      role="note"
      className={cn(
        "flex gap-3 rounded-xl border px-4 py-3 text-sm",
        NOTICE_TONES[tone],
        className
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && (
          <div className="text-[13px] text-muted-foreground">{children}</div>
        )}
      </div>
    </div>
  )
}

export function CopyButton({
  text,
  label = "Copied",
  className,
}: {
  text: string
  label?: string
  className?: string
}) {
  const copy = useCopy()
  const [done, setDone] = React.useState(false)
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={`Copy ${text}`}
      className={className}
      onClick={async () => {
        await copy(text, label)
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
    >
      {done ? <Check /> : <Copy />}
    </Button>
  )
}

/** Monospace value with a copy button, for ids and references. */
export function Mono({ children, copy }: { children: string; copy?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px]">
        {children}
      </code>
      {copy && <CopyButton text={children} />}
    </span>
  )
}

export function JsonBlock({
  value,
  className,
}: {
  value: unknown
  className?: string
}) {
  return (
    <pre
      className={cn(
        "max-h-72 scrollbar-thin overflow-auto rounded-lg bg-muted p-3 font-mono text-[12px] leading-5",
        className
      )}
    >
      {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
    </pre>
  )
}

export function Avatar({
  name,
  className,
}: {
  name: string
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground dark:bg-accent dark:text-primary",
        className
      )}
    >
      {initials(name)}
    </span>
  )
}

/** A customer shown as avatar + name + email, linking to their detail page. */
export function UserCell({ id }: { id: number }) {
  const user = userById(id)
  if (!user) return <span className="text-muted-foreground">User #{id}</span>
  return (
    <Link
      to={`/users/${user.id}`}
      className="group flex items-center gap-3 outline-none"
    >
      <Avatar name={user.full_name} />
      <div className="min-w-0">
        <p className="truncate font-medium group-hover:text-primary group-focus-visible:underline">
          {user.full_name}
        </p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
      </div>
    </Link>
  )
}

/** Inline link to a customer by id. */
export function UserLink({ id }: { id: number }) {
  const user = userById(id)
  if (!user) return <>User #{id}</>
  return (
    <Link
      to={`/users/${user.id}`}
      className="font-medium text-primary hover:underline"
    >
      {user.full_name}
    </Link>
  )
}
