import { Link } from "react-router-dom"
import { Badge } from "@/components/ui/kit"
import type { RowOverride } from "@/lib/api/catalog"
import type { OrderVertical } from "@/lib/api/orders"
import { markupText } from "@/pages/pricing/shared"

/** Link to Pricing → Overrides, showing only this item's overrides. */
export const overridesLink = (vertical: OrderVertical, serviceKey: string) =>
  `/pricing/overrides?vertical=${vertical}&service_key=${encodeURIComponent(serviceKey)}`

/**
 * A catalogue row's markup: "Standard", or its override, linking to it on
 * the Overrides page.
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
    return <span className="text-muted-foreground">Standard</span>
  return (
    <Link
      to={overridesLink(vertical, serviceKey)}
      className="flex flex-wrap gap-1 hover:opacity-80"
      title="Open these overrides in Pricing"
    >
      {overrides.slice(0, 2).map((o) => (
        <Badge key={o.id} tone={o.is_active ? "brand" : "neutral"}>
          {markupText(o.markup_type, o.markup_value)}
          {o.is_active ? "" : " (off)"}
        </Badge>
      ))}
      {overrides.length > 2 && <Badge>+{overrides.length - 2}</Badge>}
    </Link>
  )
}
