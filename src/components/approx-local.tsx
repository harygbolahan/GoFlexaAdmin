import { approxLocal, useDisplayCurrency } from "@/lib/api/display-currency"
import { cn } from "@/lib/utils"

/**
 * "≈ ₦16,000": a USD amount in the display currency (naira unless an admin
 * chose another) at today's market rate. Renders nothing until the rate is
 * known, when the currency is USD, or when it has no rate yet.
 */
export function ApproxLocal({
  usd,
  className,
}: {
  usd: number
  className?: string
}) {
  const text = approxLocal(usd, useDisplayCurrency())
  if (text === null) return null
  return (
    <span
      className={cn("tabular-nums", className)}
      title="Approximate: today's market rate, without the spread"
    >
      ≈ {text}
    </span>
  )
}
