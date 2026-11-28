import * as React from "react"
import { Link } from "react-router-dom"
import { Loader2, Send } from "lucide-react"
import { useAuth } from "@/auth/auth"
import { Button } from "@/components/ui/button"
import { Card, Field, Input, Segmented } from "@/components/ui/kit"
import { Modal } from "@/components/ui/modal"
import { Notice, PageHeader } from "@/components/ui/page"
import { useToast } from "@/components/ui/toast"
import { ApiError, errorMessage } from "@/lib/api/client"
import {
  listMailTemplates,
  previewMailTemplate,
  sendTestMail,
  type MailPreview,
  type MailScheme,
  type MailTemplate,
} from "@/lib/api/mail"
import { usePageTitle } from "@/lib/hooks"
import { cn } from "@/lib/utils"

type View = "desktop" | "phone" | "text"

/**
 * Every email the platform sends, as it will look: pick one, check it in light
 * and dark, on a wide screen, a phone or as plain text, then send yourself a
 * copy.
 */
export function EmailTemplatesPage() {
  usePageTitle("Email templates")
  const [templates, setTemplates] = React.useState<MailTemplate[] | null>(null)
  const [selected, setSelected] = React.useState<string | null>(null)
  const [scheme, setScheme] = React.useState<MailScheme>("light")
  const [view, setView] = React.useState<View>("desktop")
  const [loaded, setLoaded] = React.useState<{
    key: string
    scheme: MailScheme
    preview: MailPreview
  } | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [sending, setSending] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listMailTemplates(ctrl.signal)
      .then((list) => {
        setTemplates(list)
        setSelected((current) => current ?? list[0]?.key ?? null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [])

  React.useEffect(() => {
    if (!selected) return
    const ctrl = new AbortController()
    previewMailTemplate(selected, scheme, ctrl.signal)
      .then((preview) => {
        setLoaded({ key: selected, scheme, preview })
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
    return () => ctrl.abort()
  }, [selected, scheme])

  const current = templates?.find((t) => t.key === selected)
  const preview = loaded?.preview
  const loading = loaded?.key !== selected || loaded?.scheme !== scheme
  const groups = [...new Set((templates ?? []).map((t) => t.group))]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Email templates"
        description="Every email customers and your team receive, filled with sample details."
        actions={
          <Button disabled={!current} onClick={() => setSending(true)}>
            <Send /> Send test email
          </Button>
        }
      />

      <Notice>
        Logo, colours, support links and footer text come from{" "}
        <Link to="/settings/brand" className="font-medium underline">
          brand settings
        </Link>
        . The addresses behind the buttons are in{" "}
        <Link to="/settings/mail" className="font-medium underline">
          mail settings
        </Link>
        .
      </Notice>

      {error && (
        <Notice tone="danger" title="Couldn't load the email">
          {error}
        </Notice>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="max-h-72 scrollbar-thin overflow-y-auto p-2 lg:max-h-[calc(100dvh-8rem)]">
          {!templates && !error && (
            <div className="flex justify-center py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {groups.map((group) => (
            <div key={group} className="pb-2">
              <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {group}
              </p>
              {templates!
                .filter((t) => t.group === group)
                .map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-current={t.key === selected}
                    onClick={() => setSelected(t.key)}
                    className={cn(
                      "block w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      t.key === selected
                        ? "bg-primary/12 text-primary"
                        : "hover:bg-muted"
                    )}
                  >
                    {t.name}
                  </button>
                ))}
            </div>
          ))}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div className="min-w-0">
              <p className="font-heading font-semibold break-words">
                {preview?.subject ?? "…"}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {current?.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Appearance"
                value={scheme}
                onChange={setScheme}
                options={[
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                ]}
              />
              <Segmented
                label="View"
                value={view}
                onChange={setView}
                options={[
                  { value: "desktop", label: "Desktop" },
                  { value: "phone", label: "Phone" },
                  { value: "text", label: "Text" },
                ]}
              />
            </div>
          </div>

          <div
            className={cn(
              "relative flex justify-center",
              scheme === "dark" ? "bg-[#0B0B0E]" : "bg-[#F3F2EF]"
            )}
          >
            {loading && !error && (
              <Loader2 className="absolute top-4 right-4 size-5 animate-spin text-muted-foreground" />
            )}
            {view === "text" ? (
              <pre className="h-[75dvh] min-h-[520px] w-full scrollbar-thin overflow-auto bg-card p-5 font-mono text-[12.5px] leading-6 break-words whitespace-pre-wrap">
                {preview?.text}
              </pre>
            ) : (
              // Sandboxed with no permissions: nothing in the email can run or navigate.
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={preview?.html ?? ""}
                className={cn(
                  "h-[75dvh] min-h-[520px] w-full border-0",
                  view === "phone" && "max-w-[390px]"
                )}
              />
            )}
          </div>
        </Card>
      </div>

      {current && (
        <TestDialog
          key={current.key}
          template={current}
          open={sending}
          onOpenChange={setSending}
        />
      )}
    </div>
  )
}

function TestDialog({
  template,
  open,
  onOpenChange,
}: {
  template: MailTemplate
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const toast = useToast()
  const { user } = useAuth()
  const formId = React.useId()
  const [to, setTo] = React.useState(user?.email ?? "")
  const [error, setError] = React.useState<string | undefined>()
  const [busy, setBusy] = React.useState(false)

  const send = async () => {
    if (!to.trim()) {
      setError("Enter an email address.")
      return
    }
    setBusy(true)
    try {
      const sent = await sendTestMail(template.key, to.trim())
      toast.success("Test email sent", `Check ${sent.to}, and its spam folder.`)
      onOpenChange(false)
    } catch (err) {
      if (err instanceof ApiError && err.field("to")) {
        setError(err.field("to")!)
      } else {
        toast.error("Couldn't send it", errorMessage(err))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Send a test email"
      description={`"${template.name}" with sample details, sent right away.`}
      icon={Send}
      locked={busy}
      footer={
        <>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Send
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="pb-2"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <Field label="Send to" error={error}>
          <Input
            type="email"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setError(undefined)
            }}
            aria-invalid={Boolean(error)}
            autoFocus
          />
        </Field>
      </form>
    </Modal>
  )
}
