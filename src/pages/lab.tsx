import * as React from "react"
import {
  AlertTriangle,
  BellOff,
  CheckCircle2,
  Info,
  Loader2,
  Megaphone,
  PanelRight,
  Send,
  ShieldAlert,
  Sparkles,
  Undo2,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Modal, useConfirm } from "@/components/ui/modal"
import { useToast } from "@/components/ui/toast"
import {
  Card,
  CardHeader,
  Field,
  Input,
  Select,
  Switch,
  Textarea,
} from "@/components/ui/kit"
import { PageHeader } from "@/components/ui/page"
import { usePageTitle } from "@/lib/hooks"

type Dialog = "announce" | "success" | "panel" | "large" | null
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function LabPage() {
  usePageTitle("UI lab")
  const toast = useToast()
  const confirm = useConfirm()
  const [dialog, setDialog] = React.useState<Dialog>(null)
  const close = () => setDialog(null)

  const loadingToSuccess = async () => {
    const id = toast.loading(
      "Syncing supplier prices…",
      "Contacting 3 suppliers"
    )
    await wait(1400)
    toast.update(id, {
      variant: "success",
      title: "Prices synced",
      description: "412 products updated.",
    })
  }

  const promiseToast = () =>
    toast
      .promise(
        new Promise<number>((resolve, reject) =>
          setTimeout(
            () =>
              Math.random() > 0.35
                ? resolve(128)
                : reject(new Error("Supplier timeout")),
            1500
          )
        ),
        {
          loading: "Refreshing FX rates…",
          success: (n) => `${n} rates refreshed`,
          error: (e) => (e instanceof Error ? e.message : "Refresh failed"),
        }
      )
      .catch(() => undefined)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications & dialogs"
        description="The custom toast and modal system used across the admin."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Toasts"
            description="Stack in the bottom-right, pause on hover, dismiss with the X."
          />
          <div className="flex flex-wrap gap-2 px-5 pb-5">
            <Button
              variant="outline"
              onClick={() =>
                toast.success(
                  "Order delivered",
                  "GF-10492 was sent to the customer."
                )
              }
            >
              <CheckCircle2 className="text-success" /> Success
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                toast.error(
                  "Payment failed",
                  "The supplier rejected the request."
                )
              }
            >
              <XCircle className="text-destructive" /> Error
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                toast.warning(
                  "Supplier balance low",
                  "TextPlug has less than $50 left."
                )
              }
            >
              <AlertTriangle className="text-warning" /> Warning
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                toast.info("New feature", "Bulk refunds are now available.")
              }
            >
              <Info className="text-info" /> Info
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                toast.show({
                  variant: "success",
                  title: "Ticket closed",
                  description: "T-2291 was marked resolved.",
                  action: {
                    label: "Undo",
                    onClick: () => toast.info("Ticket reopened"),
                  },
                })
              }
            >
              <Undo2 /> With action
            </Button>
            <Button variant="outline" onClick={loadingToSuccess}>
              <Loader2 /> Loading → success
            </Button>
            <Button variant="outline" onClick={promiseToast}>
              <Sparkles /> Promise
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                toast.show({
                  variant: "warning",
                  title: "Needs attention",
                  description: "This one stays until you close it.",
                  duration: 0,
                })
              }
            >
              Persistent
            </Button>
            <Button variant="ghost" onClick={() => toast.dismiss()}>
              <BellOff /> Dismiss all
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Modals"
            description="Centred dialogs, a slide-over panel and async confirms."
          />
          <div className="flex flex-wrap gap-2 px-5 pb-5">
            <Button
              variant="outline"
              onClick={async () => {
                const ok = await confirm({
                  title: "Publish price changes?",
                  description:
                    "New markups apply to every customer immediately.",
                  confirmLabel: "Publish",
                })
                toast[ok ? "success" : "info"](ok ? "Published" : "Cancelled")
              }}
            >
              Confirm
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                const ok = await confirm({
                  title: "Wipe test orders?",
                  description:
                    "Removes every order flagged as a test. This cannot be undone.",
                  confirmLabel: "Wipe orders",
                  tone: "danger",
                  requireText: "WIPE",
                  onConfirm: () => wait(1000),
                })
                if (ok)
                  toast.error(
                    "Test orders removed",
                    "0 real orders were affected."
                  )
              }}
            >
              <ShieldAlert className="text-destructive" /> Type to confirm
            </Button>
            <Button variant="outline" onClick={() => setDialog("announce")}>
              <Megaphone /> Form modal
            </Button>
            <Button variant="outline" onClick={() => setDialog("success")}>
              <CheckCircle2 className="text-success" /> Success modal
            </Button>
            <Button variant="outline" onClick={() => setDialog("panel")}>
              <PanelRight /> Slide-over
            </Button>
            <Button variant="outline" onClick={() => setDialog("large")}>
              Large + scroll
            </Button>
          </div>
        </Card>
      </div>

      <AnnounceModal open={dialog === "announce"} onClose={close} />

      <Modal
        open={dialog === "success"}
        onOpenChange={(o) => !o && close()}
        title="Payout approved"
        description="$1,240.00 was sent to the reseller's bank account. They will receive an email receipt."
        tone="success"
        size="sm"
        footer={<Button onClick={close}>Done</Button>}
      />

      <Modal
        open={dialog === "panel"}
        onOpenChange={(o) => !o && close()}
        side="right"
        title="Quick settings"
        description="A slide-over panel for secondary tasks."
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
            <Button
              onClick={() => {
                close()
                toast.success("Preferences saved")
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <QuickSettings />
      </Modal>

      <Modal
        open={dialog === "large"}
        onOpenChange={(o) => !o && close()}
        size="lg"
        title="Supplier terms"
        description="Long content scrolls inside the modal while the header and footer stay put."
        footer={<Button onClick={close}>I have read this</Button>}
      >
        <div className="space-y-3 pb-2 text-sm leading-6 text-muted-foreground">
          {Array.from({ length: 10 }, (_, i) => (
            <p key={i}>
              <strong className="text-foreground">
                {i + 1}. Supplier clause.
              </strong>{" "}
              Orders routed to this supplier are fulfilled on a best-effort
              basis. Failed deliveries are refunded to the customer's wallet
              automatically, and supplier balances are checked before every
              purchase to avoid partial fills.
            </p>
          ))}
        </div>
      </Modal>
    </div>
  )
}

function AnnounceModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const toast = useToast()
  // A fresh form for every opening
  const [session, setSession] = React.useState(0)
  const [wasOpen, setWasOpen] = React.useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setSession((s) => s + 1)
  }
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Send announcement"
      description="Shown to customers as an in-app notification."
      icon={Megaphone}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="announce-form">
            <Send /> Send
          </Button>
        </>
      }
    >
      <AnnounceForm
        key={session}
        onSend={(audience) => {
          onClose()
          toast.success("Announcement sent", `Delivered to ${audience}.`)
        }}
      />
    </Modal>
  )
}

function AnnounceForm({ onSend }: { onSend: (audience: string) => void }) {
  const [title, setTitle] = React.useState("")
  const [audience, setAudience] = React.useState("All customers")
  const [pinned, setPinned] = React.useState(false)
  const [error, setError] = React.useState<string>()

  return (
    <form
      id="announce-form"
      noValidate
      className="space-y-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return setError("Give the announcement a title.")
        onSend(audience)
      }}
    >
      <Field label="Title" error={error}>
        <Input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            setError(undefined)
          }}
          placeholder="Scheduled maintenance tonight"
          aria-invalid={Boolean(error)}
          autoFocus
        />
      </Field>
      <Field label="Audience">
        <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
          <option>All customers</option>
          <option>Resellers only</option>
          <option>Pro tier and above</option>
        </Select>
      </Field>
      <Field label="Message">
        <Textarea placeholder="What should customers know?" />
      </Field>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm">Pin to the top of the dashboard</span>
        <Switch
          label="Pin announcement"
          checked={pinned}
          onCheckedChange={setPinned}
        />
      </div>
    </form>
  )
}

function QuickSettings() {
  const [rows, setRows] = React.useState({
    email: true,
    telegram: true,
    digest: false,
  })
  const items: [keyof typeof rows, string, string][] = [
    ["email", "Email alerts", "Failed orders and low supplier balances."],
    ["telegram", "Telegram alerts", "Instant pings to the ops channel."],
    ["digest", "Daily digest", "A summary of revenue and tickets at 8am."],
  ]
  return (
    <ul className="divide-y pb-2">
      {items.map(([key, title, desc]) => (
        <li
          key={key}
          className="flex items-center justify-between gap-4 py-3.5"
        >
          <div>
            <p className="text-sm font-medium">{title}</p>
            <p className="text-[13px] text-muted-foreground">{desc}</p>
          </div>
          <Switch
            label={title}
            checked={rows[key]}
            onCheckedChange={(v) => setRows((r) => ({ ...r, [key]: v }))}
          />
        </li>
      ))}
    </ul>
  )
}
