import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Textarea } from "@/components/ui/kit"
import { Modal, type ModalTone } from "@/components/ui/modal"
import { cn } from "@/lib/utils"

interface ReasonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  confirmLabel: string
  tone?: ModalTone
  reasonLabel?: string
  placeholder?: string
  /** Backend rules: refunds, completions and adjustments need a reason of 3+ characters. */
  optional?: boolean
  /** Extra content shown above the reason box. */
  children?: React.ReactNode
  onSubmit: (reason: string) => Promise<void> | void
}

/**
 * Confirmation dialog that asks the admin for a reason first. Most staff
 * actions in the backend (refund, complete, suspend, adjust) take one, and it
 * ends up in the audit log.
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = "default",
  reasonLabel = "Reason",
  placeholder = "Shown in the audit log",
  optional = false,
  children,
  onSubmit,
}: ReasonDialogProps) {
  const formId = React.useId()
  const [busy, setBusy] = React.useState(false)
  // Fresh form every time the dialog opens.
  const [wasOpen, setWasOpen] = React.useState(open)
  const [session, setSession] = React.useState(0)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setSession((s) => s + 1)
      setBusy(false)
    }
  }

  const submit = async (reason: string) => {
    setBusy(true)
    try {
      await onSubmit(reason)
      onOpenChange(false)
    } catch {
      // The caller reports its own validation errors; keep the dialog open.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      tone={tone}
      size="sm"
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
          <Button
            type="submit"
            form={formId}
            disabled={busy}
            className={cn(
              tone === "danger" &&
                "bg-destructive text-white hover:bg-destructive/85 dark:bg-destructive"
            )}
          >
            {busy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <ReasonForm
        key={session}
        id={formId}
        label={reasonLabel}
        placeholder={placeholder}
        optional={optional}
        onValid={submit}
      >
        {children}
      </ReasonForm>
    </Modal>
  )
}

function ReasonForm({
  id,
  label,
  placeholder,
  optional,
  onValid,
  children,
}: {
  id: string
  label: string
  placeholder: string
  optional: boolean
  onValid: (reason: string) => void
  children?: React.ReactNode
}) {
  const [reason, setReason] = React.useState("")
  const [error, setError] = React.useState<string>()

  return (
    <form
      id={id}
      noValidate
      className="space-y-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault()
        const value = reason.trim()
        if (!optional && value.length < 3) {
          setError("Enter a reason of at least 3 characters.")
          return
        }
        onValid(value)
      }}
    >
      {children}
      <Field label={optional ? `${label} (optional)` : label} error={error}>
        <Textarea
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setError(undefined)
          }}
          placeholder={placeholder}
          maxLength={255}
          aria-invalid={Boolean(error)}
          autoFocus
        />
      </Field>
    </form>
  )
}
