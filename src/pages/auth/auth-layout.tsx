import { Outlet } from "react-router-dom"
import { ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"

/** Shared frame for the sign-in pages. */
export function AuthLayout() {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-primary/25 blur-3xl"
        />
        <BrandLogo variant="dark" className="relative h-9" />
        <div className="relative max-w-sm">
          <h2 className="font-heading text-3xl leading-tight font-semibold">
            Run the marketplace from one place.
          </h2>
          <p className="mt-3 text-sm text-sidebar-foreground/65">
            Orders, wallets, suppliers, pricing and support, all configurable
            from this console.
          </p>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-sidebar-foreground/50">
          <ShieldCheck className="size-4" />
          Staff access only. Sessions and actions are logged.
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          {/* Hidden on the wrapper: the logo's own dark:block would beat lg:hidden. */}
          <div className="mb-8 lg:hidden">
            <BrandLogo className="h-8" />
          </div>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
