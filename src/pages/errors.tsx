import { Link } from "react-router-dom"
import { Compass, Lock } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { usePageTitle } from "@/lib/hooks"

function ErrorPage({
  icon: Icon,
  code,
  title,
  description,
}: {
  icon: typeof Lock
  code: string
  title: string
  description: string
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Icon className="size-6" />
      </span>
      <p className="font-heading text-sm font-semibold tracking-wider text-primary">
        {code}
      </p>
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      <Link to="/" className={buttonVariants({ className: "mt-2 px-4" })}>
        Back to dashboard
      </Link>
    </div>
  )
}

export function NotFoundPage() {
  usePageTitle("Page not found")
  return (
    <ErrorPage
      icon={Compass}
      code="404"
      title="Page not found"
      description="This page does not exist, or the record you opened was removed."
    />
  )
}

/** Mirrors the backend's 403 for staff who lack the `admin` role. */
export function ForbiddenPage() {
  usePageTitle("No access")
  return (
    <ErrorPage
      icon={Lock}
      code="403"
      title="Admins only"
      description="Your assistant account can work with orders, users, deposits and support. This area needs the admin role."
    />
  )
}
