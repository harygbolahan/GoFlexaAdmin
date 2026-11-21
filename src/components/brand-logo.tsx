import { cn } from "@/lib/utils"

const LIGHT = "/brand/goflexa-logo-light.png" // black wordmark, for light backgrounds
const DARK = "/brand/goflexa-logo-dark.png" // white wordmark, for dark backgrounds
const ICON = "/brand/goflexa-icon.png"

/**
 * GoFlexa logo. `auto` follows the theme; use `dark` / `light` when the
 * surrounding background is fixed (e.g. the always-charcoal sidebar).
 */
export function BrandLogo({
  variant = "auto",
  className = "h-8",
}: {
  variant?: "auto" | "light" | "dark"
  className?: string
}) {
  if (variant !== "auto") {
    return (
      <img
        src={variant === "dark" ? DARK : LIGHT}
        alt="GoFlexa"
        className={cn("w-auto", className)}
      />
    )
  }
  return (
    <>
      <img
        src={LIGHT}
        alt="GoFlexa"
        className={cn("w-auto dark:hidden", className)}
      />
      <img
        src={DARK}
        alt="GoFlexa"
        className={cn("hidden w-auto dark:block", className)}
      />
    </>
  )
}

export function BrandIcon({ className = "size-8" }: { className?: string }) {
  return (
    <img src={ICON} alt="GoFlexa" className={cn("object-contain", className)} />
  )
}
