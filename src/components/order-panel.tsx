import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/auth/auth"
import { DetailList, Notice, SectionCard } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { verticalLabel } from "@/data/common"
import {
  getOrder,
  orderNumber,
  type AdminOrderDetail,
} from "@/lib/api/orders"
import { fullDateTime, money, num } from "@/lib/format"
import { VerticalDetails } from "@/pages/orders/order-vertical"

/**
 * The order the complaint is about, in full: what was bought, what the
 * supplier delivered and, for admins, the logins (revealed on request and
 * audited), so staff can explain how to sign in without leaving the ticket.
 */
export function OrderPanel({
  uuid,
  title = "Order",
  onClear,
}: {
  uuid: string
  title?: string
  onClear?: () => void
}) {
  const { isAdmin } = useAuth()
  const [order, setOrder] = React.useState<AdminOrderDetail | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    getOrder(uuid, ctrl.signal)
      .then(setOrder)
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [uuid])

  if (!order) {
    return (
      <SectionCard title={title}>
        {failed ? (
          <Link
            to={`/orders/${uuid}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            Couldn't load it here. Open order #{orderNumber(uuid)}
          </Link>
        ) : (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        )}
      </SectionCard>
    )
  }

  return (
    <>
      <SectionCard
        title={title}
        description={`${verticalLabel(order.vertical)} · ${order.description}`}
        action={
          <div className="flex items-center gap-3 text-[13px] font-medium">
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                className="text-muted-foreground hover:text-foreground"
              >
                Hide
              </button>
            )}
            <Link
              to={`/orders/${order.uuid}`}
              className="text-primary hover:underline"
            >
              Open order
            </Link>
          </div>
        }
      >
        <div className="space-y-3">
          {order.status === "failed" && order.failure_reason && (
            <Notice tone="danger" title="This order failed">
              {order.failure_reason}
            </Notice>
          )}
          <DetailList
            items={[
              [
                "Order",
                <span key="n" className="font-semibold">
                  #{orderNumber(order.uuid)}
                </span>,
              ],
              ["Status", <StatusBadge key="s" status={order.status} />],
              ["Quantity", num(order.quantity)],
              [
                "Total charged",
                money(
                  Number(order.total_price.amount),
                  order.total_price.currency
                ),
              ],
              [
                "Refunded",
                order.refunded
                  ? money(
                      Number(order.refunded.amount),
                      order.refunded.currency
                    )
                  : "No",
              ],
              ["Placed", fullDateTime(order.created_at)],
            ]}
          />
        </div>
      </SectionCard>
      <VerticalDetails order={order} isAdmin={isAdmin} />
    </>
  )
}
