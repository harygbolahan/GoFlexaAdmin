import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { ChevronLeft, ChevronRight, Loader2, Webhook } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, Select } from "@/components/ui/kit"
import { SearchBox } from "@/components/ui/data-table"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { errorMessage, type PageMeta } from "@/lib/api/client"
import {
  GATEWAYS,
  listWebhooks,
  type Gateway,
  type PaymentEvent,
  type WebhookFilters,
  type WebhookShow,
} from "@/lib/api/finance"
import { DepositsNav, WebhookItem } from "@/pages/deposits/deposits"
import { num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"

const PER_PAGE = 20

const SHOW: { value: WebhookShow; label: string }[] = [
  { value: "problems", label: "Unmatched or unsigned" },
  { value: "unmatched", label: "No matching deposit" },
  { value: "invalid", label: "Signature invalid" },
  { value: "all", label: "All webhooks" },
]

/** Admins only (the route sits behind RequireAdmin). */
export function WebhooksPage() {
  usePageTitle("Webhooks")
  const [params, setParams] = useSearchParams()

  const q = params.get("q") ?? ""
  const show = (params.get("show") ?? "problems") as WebhookShow
  const gateway = params.get("gateway") ?? "all"
  const page = Math.max(1, Number(params.get("page")) || 1)

  const [search, setSearch] = React.useState(q)
  const [rows, setRows] = React.useState<PaymentEvent[]>([])
  const [meta, setMeta] = React.useState<PageMeta | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [settledKey, setSettledKey] = React.useState<string | null>(null)

  const setParam = React.useCallback(
    (key: string, value: string, empty = "all") =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value && value !== empty) next.set(key, value)
          else next.delete(key)
          if (key !== "page") next.delete("page")
          return next
        },
        { replace: true }
      ),
    [setParams]
  )

  React.useEffect(() => {
    if (search.trim() === q) return
    const id = window.setTimeout(() => setParam("q", search.trim(), ""), 300)
    return () => window.clearTimeout(id)
  }, [search, q, setParam])

  const filters: WebhookFilters = {
    q: q || undefined,
    show: show === "problems" ? undefined : show,
    gateway: gateway === "all" ? undefined : (gateway as Gateway),
    page,
    per_page: PER_PAGE,
  }
  const requestKey = JSON.stringify(filters)
  const loading = settledKey !== requestKey

  React.useEffect(() => {
    const ctrl = new AbortController()
    listWebhooks(JSON.parse(requestKey) as WebhookFilters, ctrl.signal)
      .then((res) => {
        setRows(res.data)
        setMeta(res.meta)
        setError(null)
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return
        setError(errorMessage(err, "Couldn't load webhooks."))
      })
      .finally(() => !ctrl.signal.aborted && setSettledKey(requestKey))
    return () => ctrl.abort()
  }, [requestKey])

  const lastPage = meta?.last_page ?? 1
  const total = meta?.total ?? 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposits"
        description="Wallet funding through Cryptomus (crypto) and Bachs (local). Deposits are only ever credited from the gateway's own API."
      />
      <DepositsNav />

      <Notice title="What this shows">
        Gateway webhooks that matched no deposit, or whose signature failed.
        They never credit anything: a valid webhook only makes us ask the
        gateway's API. Repeated invalid signatures can mean a wrong webhook
        secret in Settings, or someone probing the endpoint.
      </Notice>

      {error && (
        <Notice tone="danger" title="Couldn't load webhooks">
          {error}
        </Notice>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Event ID or event type"
          />
          <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto">
            <Select
              aria-label="Which webhooks"
              value={show}
              onChange={(e) => setParam("show", e.target.value, "problems")}
              className="w-full sm:w-52"
            >
              {SHOW.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by gateway"
              value={gateway}
              onChange={(e) => setParam("gateway", e.target.value)}
              className="w-full sm:w-40"
            >
              <option value="all">All gateways</option>
              {GATEWAYS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="relative p-4">
          {loading && rows.length > 0 && (
            <div className="absolute inset-0 z-10 flex items-start justify-center bg-card/60 pt-10">
              <Loader2 className="size-5 animate-spin text-primary" />
            </div>
          )}
          {loading && rows.length === 0 ? (
            <div className="flex justify-center py-14">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Webhook}
              title={
                show === "problems"
                  ? "Nothing needs a look"
                  : "No webhooks match"
              }
              description={
                show === "problems"
                  ? "Every webhook received so far matched a deposit and had a valid signature."
                  : "Try a different filter."
              }
            />
          ) : (
            <ol className="space-y-3">
              {rows.map((e) => (
                <WebhookItem key={e.id} event={e} showDeposit />
              ))}
            </ol>
          )}
        </div>

        {total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-[13px] text-muted-foreground">
            <span>
              {num(total)} webhook{total === 1 ? "" : "s"} · page {page} of{" "}
              {lastPage}
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setParam("page", String(page - 1), "1")}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Next page"
                disabled={page >= lastPage}
                onClick={() => setParam("page", String(page + 1), "1")}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
