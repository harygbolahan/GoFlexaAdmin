import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/kit"
import { Modal } from "@/components/ui/modal"
import { wait } from "@/data/common"

export type FormValues = Record<string, string | boolean>

export interface FormFieldDef {
  name: string
  label: string
  type?: "text" | "number" | "select" | "switch" | "textarea"
  options?: { value: string; label: string }[]
  hint?: string
  placeholder?: string
  required?: boolean
  /** For number fields. */
  min?: number
  max?: number
  /** Fields with `half` sit two to a row. */
  half?: boolean
  disabled?: boolean
}

interface FormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  icon?: React.ElementType
  submitLabel?: string
  fields: FormFieldDef[]
  initial: FormValues
  size?: "sm" | "md" | "lg"
  onSubmit: (values: FormValues) => void
}

/**
 * Data-driven form in a modal, for the small create/edit forms across the
 * catalogue screens. Validates required and numeric fields, shows a short
 * fake save, and starts fresh every time it opens.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  submitLabel = "Save",
  fields,
  initial,
  size = "md",
  onSubmit,
}: FormDialogProps) {
  const formId = React.useId()
  const [session, setSession] = React.useState(0)
  const [saving, setSaving] = React.useState(false)
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setSession((s) => s + 1)
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      icon={icon}
      size={size}
      locked={saving}
      footer={
        <>
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            {submitLabel}
          </Button>
        </>
      }
    >
      <FormBody
        key={session}
        id={formId}
        fields={fields}
        initial={initial}
        onValid={async (values) => {
          setSaving(true)
          await wait(650)
          onSubmit(values)
          onOpenChange(false)
        }}
      />
    </Modal>
  )
}

function FormBody({
  id,
  fields,
  initial,
  onValid,
}: {
  id: string
  fields: FormFieldDef[]
  initial: FormValues
  onValid: (values: FormValues) => void
}) {
  const [values, setValues] = React.useState<FormValues>(initial)
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  const set = (name: string, value: string | boolean) => {
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => ({ ...e, [name]: "" }))
  }

  const validate = () => {
    const found: Record<string, string> = {}
    for (const f of fields) {
      const v = values[f.name]
      if (f.type === "switch") continue
      const text = typeof v === "string" ? v.trim() : ""
      if (f.required && !text) {
        found[f.name] = `Enter ${f.label.toLowerCase()}.`
        continue
      }
      if (f.type === "number" && text) {
        const n = Number(text)
        if (Number.isNaN(n)) found[f.name] = "Enter a number."
        else if (f.min !== undefined && n < f.min)
          found[f.name] = `Must be ${f.min} or more.`
        else if (f.max !== undefined && n > f.max)
          found[f.name] = `Must be ${f.max} or less.`
      }
    }
    setErrors(found)
    return Object.keys(found).length === 0
  }

  return (
    <form
      id={id}
      noValidate
      className="grid gap-4 pb-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (validate()) onValid(values)
      }}
    >
      {fields.map((f, i) => {
        const span = f.half ? "" : "sm:col-span-2"
        const error = errors[f.name] || undefined
        if (f.type === "switch") {
          return (
            <div
              key={f.name}
              className={`${span} flex items-center justify-between gap-4 rounded-lg border p-3`}
            >
              <div>
                <p className="text-sm font-medium">{f.label}</p>
                {f.hint && (
                  <p className="text-[13px] text-muted-foreground">{f.hint}</p>
                )}
              </div>
              <Switch
                label={f.label}
                checked={values[f.name] === true}
                onCheckedChange={(c) => set(f.name, c)}
              />
            </div>
          )
        }
        return (
          <Field
            key={f.name}
            label={f.label}
            hint={f.hint}
            error={error}
            className={span}
          >
            {f.type === "select" ? (
              <Select
                value={String(values[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
                disabled={f.disabled}
              >
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            ) : f.type === "textarea" ? (
              <Textarea
                value={String(values[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
                placeholder={f.placeholder}
                aria-invalid={Boolean(error)}
              />
            ) : (
              <Input
                inputMode={f.type === "number" ? "decimal" : undefined}
                value={String(values[f.name] ?? "")}
                onChange={(e) => set(f.name, e.target.value)}
                placeholder={f.placeholder}
                aria-invalid={Boolean(error)}
                disabled={f.disabled}
                autoFocus={i === 0}
              />
            )}
          </Field>
        )
      })}
    </form>
  )
}
