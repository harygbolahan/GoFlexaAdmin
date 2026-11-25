import * as React from "react"
import { Menu } from "@base-ui/react/menu"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { Check, ChevronDown, Minus } from "lucide-react"
import { cn } from "@/lib/utils"

/* Small UI kit shared by the admin screens: card, badge, form controls, menus. */

/* -------------------------------- Card ------------------------------------ */

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-2xl border bg-card text-card-foreground shadow-xs",
        className
      )}
      {...props}
    />
  )
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 p-5 pb-3",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="font-heading text-base font-semibold">{title}</h3>
        {description && (
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  )
}

/* -------------------------------- Badge ------------------------------------ */

export type BadgeTone =
  "neutral" | "brand" | "success" | "warning" | "danger" | "info"

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  brand: "bg-primary/12 text-primary",
  success: "bg-success/14 text-success",
  warning: "bg-warning/16 text-warning",
  danger: "bg-destructive/12 text-destructive",
  info: "bg-info/14 text-info",
}

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone
  dot?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        BADGE_TONES[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

/* ---------------------------- Form controls -------------------------------- */

const CONTROL =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm transition-colors outline-none placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20"

export const Input = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input">
>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(CONTROL, className)} {...props} />
})

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(CONTROL, "h-auto min-h-24 py-2.5 leading-5", className)}
      {...props}
    />
  )
}

export function Select({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(CONTROL, "appearance-none pr-9", className)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}

export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-[13px] font-medium">{label}</span>
      {children}
      {error ? (
        <span className="block text-xs text-destructive">{error}</span>
      ) : (
        hint && (
          <span className="block text-xs text-muted-foreground">{hint}</span>
        )
      )}
    </label>
  )
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  ...props
}: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
} & Omit<
  React.ComponentProps<typeof SwitchPrimitive.Root>,
  "checked" | "onCheckedChange"
>) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 data-[checked]:bg-primary"
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[checked]:translate-x-[22px]" />
    </SwitchPrimitive.Root>
  )
}

export function Checkbox({
  checked,
  indeterminate,
  onCheckedChange,
  label,
  disabled,
}: {
  checked: boolean
  indeterminate?: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <CheckboxPrimitive.Root
      checked={checked}
      indeterminate={indeterminate}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label}
      className="flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border border-input bg-background transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40 data-[checked]:border-primary data-[checked]:bg-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[indeterminate]:border-primary data-[indeterminate]:bg-primary"
    >
      <CheckboxPrimitive.Indicator className="text-white">
        {indeterminate ? (
          <Minus className="size-3" strokeWidth={3} />
        ) : (
          <Check className="size-3" strokeWidth={3} />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-lg bg-muted p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-3 py-1 text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            value === o.value
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ----------------------------- Menu & Popover ------------------------------- */

const POPUP =
  "z-50 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl shadow-black/10 outline-none transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 dark:shadow-black/40"

export function DropdownMenu({
  trigger,
  triggerClassName,
  triggerLabel,
  align = "end",
  children,
}: {
  trigger: React.ReactNode
  triggerClassName?: string
  triggerLabel: string
  align?: "start" | "center" | "end"
  children: React.ReactNode
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={triggerLabel} className={triggerClassName}>
        {trigger}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align={align} sideOffset={6} className="z-50">
          <Menu.Popup className={cn(POPUP, "min-w-44 origin-top")}>
            {children}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

export function MenuItem({
  icon: Icon,
  danger,
  className,
  children,
  ...props
}: {
  icon?: React.ElementType
  danger?: boolean
} & React.ComponentProps<typeof Menu.Item>) {
  return (
    <Menu.Item
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
        danger &&
          "text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive",
        className
      )}
      {...props}
    >
      {Icon && <Icon className="size-4 shrink-0 opacity-80" />}
      {children}
    </Menu.Item>
  )
}

export function MenuSeparator() {
  return <div role="separator" className="my-1.5 h-px bg-border" />
}

export function Popover({
  trigger,
  triggerClassName,
  triggerLabel,
  align = "end",
  popupClassName,
  children,
}: {
  trigger: React.ReactNode
  triggerClassName?: string
  triggerLabel: string
  align?: "start" | "center" | "end"
  popupClassName?: string
  children: React.ReactNode
}) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger
        aria-label={triggerLabel}
        className={triggerClassName}
      >
        {trigger}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          align={align}
          sideOffset={8}
          className="z-50"
        >
          <PopoverPrimitive.Popup
            className={cn(POPUP, "origin-top p-0", popupClassName)}
          >
            {children}
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
