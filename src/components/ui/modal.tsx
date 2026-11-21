import * as React from "react"
import { Dialog } from "@base-ui/react/dialog"
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*  GoFlexa modals: custom skin on top of Base UI's accessible Dialog          */
/*  (focus trap, Esc, outside-click, scroll lock, aria wiring come from it).   */
/*                                                                            */
/*    <Modal open onOpenChange title description footer={...}>...</Modal>     */
/*    <Modal side="right" ...>   -> slide-over panel                          */
/*    const confirm = useConfirm(); await confirm({ title, tone: "danger" })  */
/* -------------------------------------------------------------------------- */

export type ModalTone = "default" | "danger" | "success" | "warning"
type ModalSize = "sm" | "md" | "lg"

const SIZES: Record<ModalSize, string> = {
  sm: "sm:max-w-[400px]",
  md: "sm:max-w-[520px]",
  lg: "sm:max-w-[720px]",
}

const TONES: Record<ModalTone, { icon: React.ElementType; chip: string }> = {
  default: { icon: HelpCircle, chip: "bg-primary/12 text-primary" },
  danger: { icon: AlertTriangle, chip: "bg-destructive/12 text-destructive" },
  success: { icon: CheckCircle2, chip: "bg-success/12 text-success" },
  warning: { icon: AlertTriangle, chip: "bg-warning/15 text-warning" },
}

export interface ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  /** Coloured icon chip next to the title. `false` hides it. */
  tone?: ModalTone | false
  icon?: React.ElementType
  size?: ModalSize
  /** `right` renders a slide-over panel instead of a centred dialog. */
  side?: "center" | "right"
  /** Buttons row, pinned to the bottom. */
  footer?: React.ReactNode
  /** Stop Esc / outside click / X from closing (e.g. while saving). */
  locked?: boolean
  children?: React.ReactNode
  className?: string
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  tone = false,
  icon,
  size = "md",
  side = "center",
  footer,
  locked = false,
  children,
  className,
}: ModalProps) {
  const toneStyle = tone ? TONES[tone] : null
  const Icon = icon ?? toneStyle?.icon
  const isPanel = side === "right"

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && locked) return
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px] transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup
          className={cn(
            "fixed z-50 flex flex-col overflow-hidden border bg-popover text-popover-foreground shadow-2xl shadow-black/25 outline-none",
            "transition-[opacity,scale,translate] duration-200 ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
            isPanel
              ? "inset-y-0 right-0 w-full rounded-l-2xl border-r-0 data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full sm:max-w-[460px]"
              : cn(
                  "top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl data-[ending-style]:scale-95 data-[starting-style]:scale-95",
                  SIZES[size]
                ),
            className
          )}
        >
          <header className="flex items-start gap-3.5 px-5 pt-5 pr-14 pb-3">
            {Icon && (
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  toneStyle?.chip ?? "bg-primary/12 text-primary"
                )}
              >
                <Icon className="size-5" />
              </span>
            )}
            <div className="min-w-0">
              <Dialog.Title className="font-heading text-lg leading-6 font-semibold">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-sm leading-5 text-muted-foreground">
                  {description}
                </Dialog.Description>
              )}
            </div>
          </header>

          <Dialog.Close
            disabled={locked}
            aria-label="Close"
            className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
          >
            <X className="size-4" />
          </Dialog.Close>

          {children && (
            <div className="min-h-0 flex-1 scrollbar-thin overflow-y-auto px-5 py-3">
              {children}
            </div>
          )}

          {footer && (
            <footer className="flex flex-col-reverse gap-2 border-t bg-muted/40 px-5 py-3.5 sm:flex-row sm:justify-end">
              {footer}
            </footer>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------- Confirm ---------------------------------- */

export interface ConfirmOptions {
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: ModalTone
  /** Ask the admin to type this word before the confirm button unlocks. */
  requireText?: string
  /** Runs while the dialog shows a spinner; the dialog closes when it settles. */
  onConfirm?: () => Promise<void> | void
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = React.createContext<ConfirmFn | null>(null)

interface ConfirmState {
  options: ConfirmOptions
  resolve: (value: boolean) => void
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<ConfirmState | null>(null)
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [typed, setTyped] = React.useState("")

  const confirm = React.useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setTyped("")
      setBusy(false)
      setState({ options, resolve })
      setOpen(true)
    })
  }, [])

  const settle = (value: boolean) => {
    state?.resolve(value)
    setOpen(false)
  }

  const options = state?.options
  const tone = options?.tone ?? "default"
  const needsText = Boolean(options?.requireText)
  const textOk = !needsText || typed.trim() === options?.requireText

  const handleConfirm = async () => {
    if (!options) return
    if (options.onConfirm) {
      setBusy(true)
      try {
        await options.onConfirm()
      } catch {
        // The caller reports its own errors; keep the dialog flow simple.
        setBusy(false)
        return settle(false)
      }
      setBusy(false)
    }
    settle(true)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={open}
        onOpenChange={(next) => !next && settle(false)}
        title={options?.title ?? ""}
        description={options?.description}
        tone={tone}
        size="sm"
        locked={busy}
        footer={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => settle(false)}
            >
              {options?.cancelLabel ?? "Cancel"}
            </Button>
            <Button
              disabled={!textOk || busy}
              onClick={handleConfirm}
              className={cn(
                tone === "danger" &&
                  "bg-destructive text-white hover:bg-destructive/85 dark:bg-destructive"
              )}
            >
              {busy && <Loader2 className="animate-spin" />}
              {options?.confirmLabel ?? "Confirm"}
            </Button>
          </>
        }
      >
        {needsText && (
          <label className="block space-y-1.5 pb-1">
            <span className="text-[13px] text-muted-foreground">
              Type{" "}
              <strong className="text-foreground">
                {options?.requireText}
              </strong>{" "}
              to continue
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm transition-colors outline-none focus:border-ring focus:ring-3 focus:ring-ring/30"
            />
          </label>
        )}
      </Modal>
    </ConfirmContext.Provider>
  )
}

export function useConfirm(): ConfirmFn {
  const ctx = React.useContext(ConfirmContext)
  if (!ctx) throw new Error("useConfirm must be used within a ConfirmProvider")
  return ctx
}
