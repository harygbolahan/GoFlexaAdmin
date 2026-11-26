import * as React from "react"
import { Link } from "react-router-dom"
import { FlaskConical, Loader2, Megaphone, Send, Users, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Badge,
  Card,
  CardHeader,
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui/kit"
import { useConfirm } from "@/components/ui/modal"
import { EmptyState, Notice, PageHeader } from "@/components/ui/page"
import { StatusBadge } from "@/components/ui/status"
import { useToast } from "@/components/ui/toast"
import { useLevels } from "@/lib/api/config"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  cancelBroadcast,
  CHANNELS,
  listBroadcasts,
  previewAudience,
  sendBroadcast,
  sendTestBroadcast,
  type Audience,
  type Broadcast,
  type BroadcastChannel,
  type BroadcastDraft,
} from "@/lib/api/broadcasts"
import { dateTime, num } from "@/lib/format"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

const POLL_MS = 10_000
const PLACEHOLDERS = ["{{username}}", "{{name}}", "{{brand}}"]

/**
 * BitraHQ's bulk email (and Telegram broadcast) in one: write once, pick
 * who gets it and how, test it on yourself, then send. It goes out in
 * batches, one a minute, so the mail host's limits hold.
 */
export function BroadcastsPage() {
  usePageTitle("Announcements")
  const toast = useToast()
  const confirm = useConfirm()

  const [subject, setSubject] = React.useState("")
  const [body, setBody] = React.useState("")
  const [actionText, setActionText] = React.useState("")
  const [actionUrl, setActionUrl] = React.useState("")
  const [channels, setChannels] = React.useState<BroadcastChannel[]>([
    "mail",
    "database",
  ])
  const [popup, setPopup] = React.useState(true)
  const [level, setLevel] = React.useState("")
  const levels = useLevels()
  const [below, setBelow] = React.useState("")
  const [above, setAbove] = React.useState("")
  const [active, setActive] = React.useState("")
  const [verified, setVerified] = React.useState("")
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [testing, setTesting] = React.useState(false)
  const bodyRef = React.useRef<HTMLTextAreaElement>(null)

  const audience: Audience = React.useMemo(
    () => ({
      ...(level ? { level } : {}),
      ...(below ? { balance_below: below } : {}),
      ...(above ? { balance_above: above } : {}),
      ...(active ? { active_within_days: Number(active) } : {}),
      ...(verified ? { email_verified: verified === "yes" } : {}),
    }),
    [level, below, above, active, verified]
  )
  const audienceKey = JSON.stringify(audience)

  const [preview, setPreview] = React.useState<{
    count: number
    sample: string[]
  } | null>(null)
  const [previewFor, setPreviewFor] = React.useState<string | null>(null)
  React.useEffect(() => {
    const ctrl = new AbortController()
    const id = window.setTimeout(() => {
      previewAudience(JSON.parse(audienceKey) as Audience, ctrl.signal)
        .then((p) => {
          setPreview(p)
          setPreviewFor(audienceKey)
        })
        .catch(() => {})
    }, 300)
    return () => {
      window.clearTimeout(id)
      ctrl.abort()
    }
  }, [audienceKey])
  const counting = previewFor !== audienceKey

  const [history, setHistory] = React.useState<Broadcast[] | null>(null)
  const [historyError, setHistoryError] = React.useState<string | null>(null)
  const [tick, setTick] = React.useState(0)
  React.useEffect(() => {
    const ctrl = new AbortController()
    listBroadcasts(1, ctrl.signal)
      .then((res) => {
        setHistory(res.data)
        setHistoryError(null)
      })
      .catch(
        (err) => !ctrl.signal.aborted && setHistoryError(errorMessage(err))
      )
    return () => ctrl.abort()
  }, [tick])
  const anySending = history?.some((b) => b.status === "sending") ?? false
  React.useEffect(() => {
    if (!anySending) return
    const id = window.setInterval(() => setTick((t) => t + 1), POLL_MS)
    return () => window.clearInterval(id)
  }, [anySending])

  const draft = (): BroadcastDraft => ({
    subject: subject.trim(),
    body: body.trim(),
    action_text: actionText.trim() || null,
    action_url: actionUrl.trim() || null,
    channels,
    popup,
    audience,
  })

  const showErrors = (err: unknown) => {
    if (err instanceof ApiError && Object.keys(err.errors).length) {
      const next: Record<string, string> = {}
      for (const [k, v] of Object.entries(err.errors))
        next[k.replace(/^audience\./, "")] = v[0]
      setErrors(next)
    }
  }

  const insert = (token: string) => {
    const el = bodyRef.current
    if (!el) return setBody((b) => b + token)
    const start = el.selectionStart
    const end = el.selectionEnd
    setBody((b) => b.slice(0, start) + token + b.slice(end))
    window.requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const test = async () => {
    setErrors({})
    setTesting(true)
    try {
      await sendTestBroadcast(draft())
      toast.success(
        "Test sent to you",
        "Check your email, the bell and Telegram for how it looks."
      )
    } catch (err) {
      showErrors(err)
      toast.error("Couldn't send the test", errorMessage(err))
    } finally {
      setTesting(false)
    }
  }

  const send = async () => {
    setErrors({})
    const count = preview?.count ?? 0
    const ok = await confirm({
      title: `Send to ${num(count)} ${count === 1 ? "person" : "people"}?`,
      description: (
        <>
          "{subject.trim()}" goes out by{" "}
          {[
            ...channels.map((c) => CHANNELS.find((x) => x.key === c)?.label),
            ...(popup ? ["a popup on the dashboard"] : []),
          ].join(", ")}
          , in batches of a few at a time each minute. People who turned off
          "News and announcements" for a channel won't get it there. You can
          cancel while it is sending.
        </>
      ),
      confirmLabel: "Send announcement",
      requireText: count >= 100 ? "SEND" : undefined,
      onConfirm: async () => {
        try {
          await sendBroadcast(draft(), count)
          toast.success("Sending started", "Progress shows in the list below.")
          setSubject("")
          setBody("")
          setActionText("")
          setActionUrl("")
          setTick((t) => t + 1)
        } catch (err) {
          showErrors(err)
          toast.error("Couldn't send", errorMessage(err))
          throw err
        }
      },
    })
    void ok
  }

  const cancel = async (b: Broadcast) => {
    await confirm({
      title: "Stop this announcement?",
      description: `${num(b.sent_count)} of ${num(b.recipients_count)} people already have it. The rest won't get it.`,
      confirmLabel: "Stop sending",
      tone: "danger",
      onConfirm: async () => {
        try {
          await cancelBroadcast(b.id)
          setTick((t) => t + 1)
        } catch (err) {
          toast.error("Couldn't stop it", errorMessage(err))
          throw err
        }
      },
    })
  }

  const ready =
    subject.trim() !== "" &&
    body.trim() !== "" &&
    (channels.length > 0 || popup) &&
    (preview?.count ?? 0) > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Tell customers about new services, offers or downtime, by email, in-app and Telegram."
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="Message"
            description="Plain text. A blank line starts a new paragraph."
          />
          <div className="space-y-4 px-5 pb-5">
            <Field label="Subject" error={errors.subject}>
              <Input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={150}
                placeholder="New USA numbers are in"
              />
            </Field>
            <Field label="Message" error={errors.body}>
              <Textarea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={9}
                maxLength={10000}
                placeholder={"Hi {{name}},\n\nWe just added …"}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              Insert:
              {PLACEHOLDERS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => insert(p)}
                  className="rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[11px] hover:bg-accent"
                >
                  {p}
                </button>
              ))}
              <span>filled in for each person.</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Button text (optional)" error={errors.action_text}>
                <Input
                  value={actionText}
                  onChange={(e) => setActionText(e.target.value)}
                  maxLength={40}
                  placeholder="Buy now"
                />
              </Field>
              <Field label="Button link" error={errors.action_url}>
                <Input
                  value={actionUrl}
                  onChange={(e) => setActionUrl(e.target.value)}
                  placeholder="https://…"
                  inputMode="url"
                />
              </Field>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium">Send by</legend>
              {CHANNELS.map((c) => (
                <label
                  key={c.key}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"
                >
                  <Checkbox
                    label={c.label}
                    checked={channels.includes(c.key)}
                    onCheckedChange={(on) =>
                      setChannels((cur) =>
                        on ? [...cur, c.key] : cur.filter((x) => x !== c.key)
                      )
                    }
                  />
                  <span className="font-medium">{c.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {c.note}
                  </span>
                </label>
              ))}
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm">
                <Checkbox
                  label="Popup on dashboard"
                  checked={popup}
                  onCheckedChange={(on) => setPopup(on === true)}
                />
                <span className="font-medium">Popup</span>
                <span className="text-xs text-muted-foreground">
                  Shows when they open their dashboard, until they close it
                </span>
              </label>
              {errors.channels && (
                <p className="text-xs text-destructive">{errors.channels}</p>
              )}
            </fieldset>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader
              title="Who gets it"
              description="Active customers only; staff and suspended accounts never."
            />
            <div className="space-y-3 px-5 pb-5">
              <Field label="Level">
                <Select value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value="">Every level</option>
                  {levels.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Balance below ($)" error={errors.balance_below}>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={below}
                    onChange={(e) => setBelow(e.target.value)}
                  />
                </Field>
                <Field label="Balance above ($)" error={errors.balance_above}>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={above}
                    onChange={(e) => setAbove(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Signed in">
                <Select
                  value={active}
                  onChange={(e) => setActive(e.target.value)}
                >
                  <option value="">Any time</option>
                  <option value="7">In the last 7 days</option>
                  <option value="30">In the last 30 days</option>
                  <option value="90">In the last 90 days</option>
                </Select>
              </Field>
              <Field label="Email">
                <Select
                  value={verified}
                  onChange={(e) => setVerified(e.target.value)}
                >
                  <option value="">Verified or not</option>
                  <option value="yes">Verified only</option>
                  <option value="no">Not verified</option>
                </Select>
              </Field>
              <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
                <Users className="size-5 text-primary" />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold tabular-nums">
                    {counting && !preview
                      ? "Counting…"
                      : `${num(preview?.count ?? 0)} ${preview?.count === 1 ? "person" : "people"}`}
                    {counting && preview && (
                      <Loader2 className="ml-2 inline size-3.5 animate-spin" />
                    )}
                  </p>
                  {preview && preview.sample.length > 0 && (
                    <p className="truncate text-xs text-muted-foreground">
                      e.g. {preview.sample.map((u) => `@${u}`).join(", ")}
                    </p>
                  )}
                </div>
              </div>
              {errors.audience && (
                <p className="text-xs text-destructive">{errors.audience}</p>
              )}
              {errors.expected_recipients && (
                <p className="text-xs text-destructive">
                  {errors.expected_recipients}
                </p>
              )}
            </div>
          </Card>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              className="flex-1"
              onClick={test}
              disabled={
                testing ||
                !subject.trim() ||
                !body.trim() ||
                channels.length === 0
              }
            >
              {testing ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FlaskConical />
              )}{" "}
              Send me a test
            </Button>
            <Button
              className="flex-1"
              onClick={send}
              disabled={!ready || counting}
            >
              <Send /> Send to {num(preview?.count ?? 0)}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Batch size and the mail server are in{" "}
            <Link
              to="/settings/mail"
              className="font-medium text-primary hover:underline"
            >
              Settings → Mail
            </Link>
            .
          </p>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="Sent announcements"
          description={
            anySending ? "Updating while one is sending." : undefined
          }
        />
        {historyError && (
          <div className="px-5 pb-5">
            <Notice tone="danger" title="Couldn't load the list">
              {historyError}
            </Notice>
          </div>
        )}
        {history === null && !historyError ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        ) : history && history.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="Nothing sent yet"
            description="Announcements you send show here with their progress."
          />
        ) : (
          <ul className="divide-y">
            {history?.map((b) => {
              const pct = b.recipients_count
                ? Math.min(
                    100,
                    Math.round((b.sent_count / b.recipients_count) * 100)
                  )
                : 100
              return (
                <li
                  key={b.id}
                  className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{b.subject}</p>
                      <StatusBadge
                        status={b.status}
                        tone={
                          b.status === "sending"
                            ? "info"
                            : b.status === "sent"
                              ? "success"
                              : "neutral"
                        }
                      />
                      {b.popup && <Badge tone="neutral">Popup</Badge>}
                      {b.channels.map((c) => (
                        <Badge key={c} tone="neutral">
                          {CHANNELS.find((x) => x.key === c)?.label ?? c}
                        </Badge>
                      ))}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {num(b.sent_count)} of {num(b.recipients_count)} reached ·
                      by {b.created_by_name ?? "—"} · {dateTime(b.created_at)}
                    </p>
                    {b.status === "sending" && (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full bg-primary transition-all"
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {b.status === "sending" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => cancel(b)}
                    >
                      <X /> Stop
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
