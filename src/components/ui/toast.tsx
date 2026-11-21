import * as React from "react"
import { createPortal } from "react-dom"
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react"
import { cn } from "@/lib/utils"

/* -------------------------------------------------------------------------- */
/*  GoFlexa toast: custom notification system (no third-party toast library)   */
/*                                                                            */
/*    const toast = useToast()                                                */
/*    toast.success("Saved", "Pricing updated")                               */
/*    const id = toast.loading("Saving...")                                   */
/*    toast.update(id, { variant: "success", title: "Saved" })                */
/*    toast.promise(fetchThing(), { loading, success, error })                */
/* -------------------------------------------------------------------------- */

export type ToastVariant = "success" | "error" | "warning" | "info" | "loading"

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastOptions {
  title: string
  description?: string
  variant?: ToastVariant
  /** Milliseconds before auto-dismiss. 0 keeps it until dismissed. */
  duration?: number
  action?: ToastAction
}

interface ToastItem extends ToastOptions {
  id: string
  variant: ToastVariant
  duration: number
  /** Bumped on update() so the countdown restarts. */
  version: number
  leaving: boolean
}

interface PromiseMessages<T> {
  loading: string
  success: string | ((value: T) => string)
  error: string | ((error: unknown) => string)
}

export interface ToastApi {
  show: (options: ToastOptions) => string
  success: (title: string, description?: string) => string
  error: (title: string, description?: string) => string
  warning: (title: string, description?: string) => string
  info: (title: string, description?: string) => string
  loading: (title: string, description?: string) => string
  update: (id: string, options: Partial<ToastOptions>) => void
  dismiss: (id?: string) => void
  promise: <T>(promise: Promise<T>, messages: PromiseMessages<T>) => Promise<T>
}

const MAX_VISIBLE = 4
const EXIT_MS = 200
const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 5000,
  warning: 6000,
  error: 7000,
  loading: 0,
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: React.ElementType; chip: string; bar: string }
> = {
  success: {
    icon: CheckCircle2,
    chip: "bg-success/15 text-success",
    bar: "bg-success",
  },
  error: {
    icon: XCircle,
    chip: "bg-destructive/15 text-destructive",
    bar: "bg-destructive",
  },
  warning: {
    icon: AlertTriangle,
    chip: "bg-warning/15 text-warning",
    bar: "bg-warning",
  },
  info: { icon: Info, chip: "bg-info/15 text-info", bar: "bg-info" },
  loading: {
    icon: Loader2,
    chip: "bg-primary/15 text-primary",
    bar: "bg-primary",
  },
}

const ToastContext = React.createContext<ToastApi | null>(null)

let counter = 0
const nextId = () =>
  `toast-${Date.now().toString(36)}-${(counter++).toString(36)}`

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([])

  // Mark as leaving first so the exit animation plays, then drop it from the list.
  const dismiss = React.useCallback((id?: string) => {
    setItems((list) =>
      list.map((t) => (!id || t.id === id ? { ...t, leaving: true } : t))
    )
    window.setTimeout(() => {
      setItems((list) => list.filter((t) => !t.leaving))
    }, EXIT_MS)
  }, [])

  const show = React.useCallback((options: ToastOptions) => {
    const variant = options.variant ?? "info"
    const item: ToastItem = {
      ...options,
      id: nextId(),
      variant,
      duration: options.duration ?? DEFAULT_DURATION[variant],
      version: 0,
      leaving: false,
    }
    setItems((list) => [...list, item].slice(-MAX_VISIBLE))
    return item.id
  }, [])

  const update = React.useCallback(
    (id: string, options: Partial<ToastOptions>) => {
      setItems((list) =>
        list.map((t) => {
          if (t.id !== id) return t
          const variant = options.variant ?? t.variant
          return {
            ...t,
            ...options,
            variant,
            // Switching variant (e.g. loading -> success) picks up that variant's default timing
            duration:
              options.duration ??
              (options.variant ? DEFAULT_DURATION[variant] : t.duration),
            version: t.version + 1,
            leaving: false,
          }
        })
      )
    },
    []
  )

  const api = React.useMemo<ToastApi>(() => {
    const make =
      (variant: ToastVariant) => (title: string, description?: string) =>
        show({ title, description, variant })
    return {
      show,
      success: make("success"),
      error: make("error"),
      warning: make("warning"),
      info: make("info"),
      loading: make("loading"),
      update,
      dismiss,
      promise: async (promise, messages) => {
        const id = show({ title: messages.loading, variant: "loading" })
        try {
          const value = await promise
          update(id, {
            variant: "success",
            title:
              typeof messages.success === "function"
                ? messages.success(value)
                : messages.success,
          })
          return value
        } catch (error) {
          update(id, {
            variant: "error",
            title:
              typeof messages.error === "function"
                ? messages.error(error)
                : messages.error,
          })
          throw error
        }
      },
    }
  }, [show, update, dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <ToastViewport items={items} onDismiss={dismiss} />,
        document.body
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = React.useContext(ToastContext)
  if (!ctx) throw new Error("useToast must be used within a ToastProvider")
  return ctx
}

/* ------------------------------- Viewport --------------------------------- */

function ToastViewport({
  items,
  onDismiss,
}: {
  items: ToastItem[]
  onDismiss: (id?: string) => void
}) {
  return (
    <section
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-end gap-2.5 sm:inset-x-auto sm:right-5 sm:bottom-5"
    >
      {items.map((item) => (
        <ToastCard key={item.id} item={item} onDismiss={onDismiss} />
      ))}
    </section>
  )
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem
  onDismiss: (id?: string) => void
}) {
  const {
    id,
    variant,
    title,
    description,
    action,
    duration,
    version,
    leaving,
  } = item
  const style = VARIANT_STYLES[variant]
  const Icon = style.icon

  // Auto-dismiss with pause-on-hover: track how much time is left.
  const remaining = React.useRef(duration)
  const startedAt = React.useRef(0)
  const timer = React.useRef<number | undefined>(undefined)

  const stop = React.useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }, [])

  const start = React.useCallback(() => {
    stop()
    if (remaining.current <= 0) return
    startedAt.current = Date.now()
    timer.current = window.setTimeout(() => onDismiss(id), remaining.current)
  }, [id, onDismiss, stop])

  React.useEffect(() => {
    remaining.current = duration
    if (duration > 0) start()
    return stop
  }, [duration, version, start, stop])

  const pause = () => {
    if (timer.current === undefined) return
    remaining.current -= Date.now() - startedAt.current
    stop()
  }

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      onMouseEnter={pause}
      onMouseLeave={() => duration > 0 && start()}
      onFocus={pause}
      onBlur={() => duration > 0 && start()}
      className={cn(
        "toast-item pointer-events-auto relative w-full overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl shadow-black/10 sm:w-[372px] dark:shadow-black/40",
        leaving ? "toast-exit" : "toast-enter"
      )}
    >
      <div className="flex items-start gap-3 p-3.5 pr-9">
        <span
          className={cn(
            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
            style.chip
          )}
        >
          <Icon
            className={cn(
              "size-[18px]",
              variant === "loading" && "animate-spin"
            )}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm leading-5 font-semibold">
            {title}
          </p>
          {description && (
            <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">
              {description}
            </p>
          )}
          {action && (
            <button
              type="button"
              onClick={() => {
                action.onClick()
                onDismiss(id)
              }}
              className="mt-2 rounded text-[13px] font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {action.label}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(id)}
        className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <X className="size-3.5" />
      </button>

      {duration > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-muted">
          <div
            key={version}
            className={cn("toast-progress h-full", style.bar)}
            style={{ ["--toast-duration" as string]: `${duration}ms` }}
          />
        </div>
      )}
    </div>
  )
}
