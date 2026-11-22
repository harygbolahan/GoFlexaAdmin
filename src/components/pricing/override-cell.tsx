import { Link } from "react-router-dom"
import { Badge } from "@/components/ui/kit"
import type { RowOverride } from "@/lib/api/catalog"
import type { OrderVertical } from "@/lib/api/orders"
import { tierLabel } from "@/data/common"
import { markupText } from "@/pages/pricing/shared"

/** Link to Pricing → Overrides, showing only this item's overrides. */
export const overridesLink = (vertical: OrderVertical, serviceKey: string) =>
  `/pricing/overrides?vertical=${vertical}&service_key=${encodeURIComponent(serviceKey)}`

/**
 * A catalogue row's markup: "Tier default", or its overrides (every-tier
 * first), linking to them on the Overrides page.
 */
export function OverrideCell({
  vertical,
  serviceKey,
  overrides,
}: {
  vertical: OrderVertical
  serviceKey: string | null
  overrides: RowOverride[]
}) {
  if (!overrides.length || !serviceKey)
    return <span className="text-muted-foreground">Tier default</span>
  return (
    <Link
      to={overridesLink(vertical, serviceKey)}
      className="flex flex-wrap gap-1 hover:opacity-80"
      title="Open these overrides in Pricing"
    >
      {overrides.slice(0, 2).map((o) => (
        <Badge key={o.id} tone={o.is_active ? "brand" : "neutral"}>
          {o.tier ? tierLabel(o.tier) : "All"}{" "}
          {markupText(o.markup_type, o.markup_value)}
          {o.is_active ? "" : " (off)"}
        </Badge>
      ))}
      {overrides.length > 2 && <Badge>+{overrides.length - 2}</Badge>}
    </Link>
  )
}
