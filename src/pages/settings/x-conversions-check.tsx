import * as React from "react"
import { Loader2, PlugZap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge, type BadgeTone } from "@/components/ui/kit"
import { Notice } from "@/components/ui/page"
import { errorMessage } from "@/lib/api/client"
import {
  checkXConversions,
  type XConversionsCheck,
  type XEventCheck,
} from "@/lib/api/settings"

const EVENTS: { key: keyof XConversionsCheck["events"]; label: string }[] = [
  { key: "signup", label: "Sign-up" },
  { key: "deposit", label: "Deposit" },
  { key: "order", label: "Order" },
]

const STATUS: Record<
  XEventCheck["status"],
  { label: string; tone: BadgeTone }
> = {
  ok: { label: "Works", tone: "success" },
  wrong: { label: "Wrong ID", tone: "danger" },
  not_set: { label: "Not set", tone: "neutral" },
  unknown: { label: "Not checked", tone: "warning" },
}

/**
 * Settings → Tracking & pixels → X Conversions API: asks the server to try the
 * saved pixel ID, token and event IDs against X. Nothing is recorded in X.
 */
export function XConversionsCheckPanel({ unsaved }: { unsaved: boolean }) {
  const [checking, setChecking] = React.useState(false)
  const [result, setResult] = React.useState<XConversionsCheck | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const run = async () => {
    setChecking(true)
    setError(null)
    try {
      setResult(await checkXConversions())
    } catch (err) {
      setResult(null)
      setError(errorMessage(err))
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="space-y-3 border-t px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {unsaved
            ? "Save your changes first: the check uses the saved settings."
            : "Checks the token and each event ID with X. Nothing is recorded in X."}
        </p>
        <Button variant="outline" disabled={checking || unsaved} onClick={run}>
          {checking ? <Loader2 className="animate-spin" /> : <PlugZap />}
          Check connection
        </Button>
      </div>

      {error && (
        <Notice tone="danger" title="The check didn't run">
          {error}
        </Notice>
      )}

      {result && (
        <Notice
          tone={result.ok ? (result.enabled ? "info" : "warning") : "danger"}
          title={result.message}
        >
          <ul className="mt-2 space-y-1.5">
            {EVENTS.map(({ key, label }) => {
              const event = result.events[key]
              const status = STATUS[event.status]
              return (
                <li key={key} className="flex flex-wrap items-baseline gap-2">
                  <span className="w-16 font-medium">{label}</span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  {event.event_id && (
                    <code className="text-xs text-muted-foreground">
                      {event.event_id}
                    </code>
                  )}
                  {event.status !== "ok" && (
                    <span className="text-xs text-muted-foreground">
                      {event.message}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </Notice>
      )}
    </div>
  )
}
