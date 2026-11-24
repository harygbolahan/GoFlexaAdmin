import * as React from "react"
import { KeyRound, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { EmptyState, SectionCard } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { errorMessage } from "@/lib/api/client"
import {
  ABILITY_LABEL,
  revokeAllDeveloperTokens,
  revokeDeveloperToken,
  userDeveloperTokens,
  type DeveloperToken,
} from "@/lib/api/users"
import { fullDateTime, timeAgo } from "@/lib/format"

/**
 * A customer's developer API tokens. Staff see them; admins revoke one or
 * all. Revoking stops the integration at once (the customer's app sessions
 * are untouched).
 */
export function DeveloperTokensCard({
  userId,
  name,
  onChange,
}: {
  userId: number
  name: string
  onChange: () => void
}) {
  const confirm = useConfirm()
  const toast = useToast()
  const [tokens, setTokens] = React.useState<DeveloperToken[] | null>(null)
  const [canRevoke, setCanRevoke] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [version, setVersion] = React.useState(0)

  React.useEffect(() => {
    const controller = new AbortController()
    userDeveloperTokens(userId, controller.signal).then(
      ({ data, meta }) => {
        setTokens(data)
        setCanRevoke(meta.can_revoke === true)
        setError(null)
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err))
      }
    )
    return () => controller.abort()
  }, [userId, version])

  const changed = () => {
    setVersion((v) => v + 1)
    onChange()
  }

  const revoke = (token: DeveloperToken) =>
    confirm({
      title: `Revoke "${token.name}"?`,
      description: `${name}'s integration using this token stops working at once. They can create a new one.`,
      confirmLabel: "Revoke token",
      tone: "danger",
      onConfirm: async () => {
        try {
          await revokeDeveloperToken(userId, token.id)
          toast.success("Token revoked")
          changed()
        } catch (err) {
          toast.error("That didn't work", errorMessage(err))
          throw err
        }
      },
    })

  const revokeAll = () =>
    confirm({
      title: `Revoke all of ${name}'s API tokens?`,
      description:
        "Every integration they run stops at once. Their app sessions stay signed in.",
      confirmLabel: "Revoke all",
      tone: "danger",
      onConfirm: async () => {
        try {
          const { revoked } = await revokeAllDeveloperTokens(userId)
          toast.success(`${revoked} token${revoked === 1 ? "" : "s"} revoked`)
          changed()
        } catch (err) {
          toast.error("That didn't work", errorMessage(err))
          throw err
        }
      },
    })

  return (
    <SectionCard
      title="Developer API tokens"
      description="Tokens this customer made for their own integrations."
      action={
        canRevoke && tokens && tokens.length > 1 ? (
          <Button size="sm" variant="outline" onClick={revokeAll}>
            Revoke all
          </Button>
        ) : undefined
      }
    >
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!error && !tokens && (
        <div className="flex justify-center py-6 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}
      {tokens && tokens.length === 0 && (
        <EmptyState
          icon={KeyRound}
          title="No tokens"
          description="They haven't created any API tokens."
        />
      )}
      {tokens && tokens.length > 0 && (
        <ul className="divide-y divide-border">
          {tokens.map((token) => (
            <li
              key={token.id}
              className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-1">
                <p className="truncate font-medium">{token.name}</p>
                <div className="flex flex-wrap gap-1">
                  {token.abilities.map((a) => (
                    <Badge key={a} tone="brand">
                      {ABILITY_LABEL[a] ?? a}
                    </Badge>
                  ))}
                  {token.expires_at && (
                    <Badge>Expires {fullDateTime(token.expires_at)}</Badge>
                  )}
                </div>
                <p className="text-[13px] text-muted-foreground">
                  Created {fullDateTime(token.created_at)} ·{" "}
                  {token.last_used_at
                    ? `last used ${timeAgo(token.last_used_at)}`
                    : "never used"}
                </p>
                <p className="truncate text-[13px] text-muted-foreground">
                  IPs:{" "}
                  {token.allowed_ips?.length
                    ? token.allowed_ips.join(", ")
                    : "any"}
                </p>
              </div>
              {canRevoke && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => revoke(token)}
                >
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
