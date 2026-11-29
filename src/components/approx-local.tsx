import type { LocalMoney } from "@/lib/api/dashboard"
import { approxLocal, useDisplayCurrency } from "@/lib/api/display-currency"
import { localMoney } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * "≈ ₦16,000": a USD amount in the display currency (naira unless an admin
 * chose another) at today's market rate. Renders nothing until the rate is
 * known, when the currency is USD, or when it has no rate yet.
 *
 * "local" is the server's own figure, used instead where it holds some of the
 * old site's sales: their naira is exact, so it has no "≈" unless newer sales
 * are mixed in.
 */
export function ApproxLocal({
  usd,
  local,
  className,
}: {
  usd: number
  local?: LocalMoney | null
  className?: string
}) {
  const display = useDisplayCurrency()
  if (local) {
    return (
      <span
        className={cn("tabular-nums", className)}
        title={
          local.approximate
            ? "The old site's part is exact; the rest is at today's market rate"
            : "As recorded on the old site"
        }
      >
        {local.approximate && "≈ "}
        {localMoney(Number(local.amount), local.currency)}
      </span>
    )
  }
  const text = approxLocal(usd, display)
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
