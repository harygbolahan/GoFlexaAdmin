import * as React from "react"
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Checkbox, Input, Segmented, Textarea } from "@/components/ui/kit"
import { errorMessage } from "@/lib/api/client"
import { listFiveSimCountries, type FiveSimCountry } from "@/lib/api/providers"

/*
 * Friendly editors for settings the API stores as JSON. Each one reads the
 * form text (JSON) and writes it back, so the page's dirty tracking, reset
 * and save logic work unchanged. Blank entries stay while editing and are
 * dropped by cleanJson() when saving.
 */

export type FieldEditor =
  /** {"type": "...", "value": "..."}: a kind picker and an amount. */
  | {
      kind: "amount"
      types: { value: string; label: string; unit: string; help?: string }[]
    }
  /** A list of values picked from a fixed set. */
  | {
      kind: "choices"
      options: { value: string; label: string }[]
    }
  /** A list of short values typed one at a time, shown as chips. */
  | {
      kind: "tags"
      placeholder?: string
      numeric?: boolean
      suffix?: string
      lower?: boolean
      sort?: boolean
    }
  /** 5SIM's own country list as a searchable checklist (needs the backend to reach 5SIM). */
  | { kind: "fivesim-countries"; max: number }
  /** A list of sentences, one per row, in order. */
  | { kind: "lines"; placeholder?: string; addLabel: string }
  /** A list of objects, one card per item. */
  | {
      kind: "records"
      itemLabel: string
      addLabel: string
      columns: RecordColumn[]
      /** Fills `to` from `from` for items added in this session. */
      slug?: { from: string; to: string }
    }

export interface RecordColumn {
  name: string
  label: string
  placeholder?: string
  /** A list of lines, one value per line, instead of one text value. */
  lines?: boolean
  case?: "upper" | "lower"
  /** Takes the full width of the card. */
  wide?: boolean
}

/** Editors that need the whole row width rather than the right-hand column. */
export function isWideEditor(editor: FieldEditor): boolean {
  return editor.kind === "records" || editor.kind === "fivesim-countries"
}

/* --------------------------------- Helpers --------------------------------- */

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const asText = (v: unknown): string =>
  typeof v === "string" || typeof v === "number" ? String(v) : ""
const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {}

const encode = (v: unknown) => JSON.stringify(v, null, 2)

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
}

function applyCase(text: string, c?: "upper" | "lower"): string {
  if (c === "upper") return text.toUpperCase()
  if (c === "lower") return text.toLowerCase()
  return text
}

/** Drops blank entries and trims text, ready to send to the API. */
export function cleanJson(editor: FieldEditor, value: unknown): unknown {
  switch (editor.kind) {
    case "amount": {
      const v = asRecord(value)
      return { ...v, value: asText(v.value).trim() }
    }
    case "lines":
      return asList(value)
        .map((x) => asText(x).trim())
        .filter(Boolean)
    case "records":
      return asList(value)
        .map((item) => {
          const row = asRecord(item)
          const out: Record<string, unknown> = {}
          for (const col of editor.columns) {
            out[col.name] = col.lines
              ? asList(row[col.name])
                  .map((x) => asText(x).trim())
                  .filter(Boolean)
              : asText(row[col.name]).trim()
          }
          return out
        })
        .filter((row) =>
          editor.columns.some((col) =>
            col.lines
              ? (row[col.name] as unknown[]).length > 0
              : row[col.name] !== ""
          )
        )
    default:
      return value
  }
}

/* --------------------------------- Switch ---------------------------------- */

export function JsonEditor({
  editor,
  text,
  onChange,
  label,
  invalid,
}: {
  editor: FieldEditor
  text: string
  onChange: (text: string) => void
  label: string
  invalid: boolean
}) {
  const value = parse(text)
  switch (editor.kind) {
    case "amount":
      return (
        <AmountEditor
          editor={editor}
          value={value}
          onChange={(v) => onChange(encode(v))}
          label={label}
          invalid={invalid}
        />
      )
    case "choices":
      return (
        <ChoicesEditor
          editor={editor}
          value={asList(value).map(asText)}
          onChange={(v) => onChange(encode(v))}
          label={label}
        />
      )
    case "tags":
      return (
        <TagsEditor
          editor={editor}
          value={asList(value)}
          onChange={(v) => onChange(encode(v))}
          label={label}
          invalid={invalid}
        />
      )
    case "fivesim-countries":
      return (
        <FiveSimCountriesEditor
          max={editor.max}
          value={asList(value).map(asText)}
          onChange={(v) => onChange(encode(v))}
          label={label}
        />
      )
    case "lines":
      return (
        <LinesEditor
          editor={editor}
          value={asList(value).map(asText)}
          onChange={(v) => onChange(encode(v))}
          label={label}
          invalid={invalid}
        />
      )
    case "records":
      return (
        <RecordsEditor
          editor={editor}
          value={asList(value).map(asRecord)}
          onChange={(v) => onChange(encode(v))}
          label={label}
          invalid={invalid}
        />
      )
  }
}

/* --------------------------------- Amount ---------------------------------- */

function AmountEditor({
  editor,
  value,
  onChange,
  label,
  invalid,
}: {
  editor: Extract<FieldEditor, { kind: "amount" }>
  value: unknown
  onChange: (v: unknown) => void
  label: string
  invalid: boolean
}) {
  const v = asRecord(value)
  const type = editor.types.find((t) => t.value === v.type) ?? editor.types[0]
  const amount = asText(v.value)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label={`${label} type`}
          value={type.value}
          options={editor.types.map((t) => ({
            value: t.value,
            label: t.label,
          }))}
          onChange={(t) => onChange({ ...v, type: t, value: amount })}
        />
        <div className="relative w-36">
          <Input
            aria-label={`${label} amount`}
            inputMode="decimal"
            value={amount}
            aria-invalid={invalid}
            onChange={(e) =>
              onChange({ ...v, type: type.value, value: e.target.value })
            }
            className="pr-14"
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
            {type.unit}
          </span>
        </div>
      </div>
      {type.help && (
        <p className="text-xs text-muted-foreground">{type.help}</p>
      )}
    </div>
  )
}

/* --------------------------------- Choices --------------------------------- */

function ChoicesEditor({
  editor,
  value,
  onChange,
  label,
}: {
  editor: Extract<FieldEditor, { kind: "choices" }>
  value: string[]
  onChange: (v: string[]) => void
  label: string
}) {
  // A saved value that is not in the list stays visible so it isn't lost silently.
  const known = new Set(editor.options.map((o) => o.value))
  const options = [
    ...editor.options,
    ...value.filter((x) => !known.has(x)).map((x) => ({ value: x, label: x })),
  ]
  const toggle = (v: string, on: boolean) => {
    const next = on ? [...value, v] : value.filter((x) => x !== v)
    // Keep the list's order the same as the options, whatever was ticked first.
    onChange(options.map((o) => o.value).filter((x) => next.includes(x)))
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-x-4 gap-y-2 sm:grid-cols-2"
    >
      {options.map((o) => (
        <div key={o.value} className="flex items-center gap-2.5">
          <Checkbox
            label={o.label}
            checked={value.includes(o.value)}
            onCheckedChange={(on) => toggle(o.value, on)}
          />
          <span className="text-[13px]">{o.label}</span>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------ 5SIM countries ----------------------------- */

function FiveSimCountriesEditor({
  max,
  value,
  onChange,
  label,
}: {
  max: number
  value: string[]
  onChange: (v: string[]) => void
  label: string
}) {
  const [countries, setCountries] = React.useState<FiveSimCountry[] | null>(
    null
  )
  const [error, setError] = React.useState<string | null>(null)
  const [query, setQuery] = React.useState("")
  const [version, setVersion] = React.useState(0)
  const [refreshing, setRefreshing] = React.useState(false)

  React.useEffect(() => {
    const ctrl = new AbortController()
    listFiveSimCountries(version > 0, ctrl.signal)
      .then((list) => {
        setCountries(list)
        setError(null)
      })
      .catch((err) => !ctrl.signal.aborted && setError(errorMessage(err)))
      .finally(() => !ctrl.signal.aborted && setRefreshing(false))
    return () => ctrl.abort()
  }, [version])

  const known = new Set((countries ?? []).map((c) => c.code))
  // A saved country 5SIM no longer lists stays visible, so it isn't dropped silently.
  const rows = [
    ...(countries ?? []),
    ...value
      .filter((code) => countries && !known.has(code))
      .map((code) => ({
        code,
        name: code,
        iso: null,
        selected: true,
        services: 0,
      })),
  ]
  const needle = query.trim().toLowerCase()
  const shown = needle
    ? rows.filter(
        (c) =>
          c.name.toLowerCase().includes(needle) ||
          c.code.includes(needle) ||
          (c.iso ?? "").toLowerCase() === needle
      )
    : rows
  const atLimit = value.length >= max

  const toggle = (code: string, on: boolean) => {
    const next = on ? [...value, code] : value.filter((x) => x !== code)
    // Keep the list in the order 5SIM lists the countries.
    const order = rows.map((c) => c.code)
    onChange(order.filter((x) => next.includes(x)))
  }

  if (error) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-destructive">
          Couldn't load 5SIM's countries: {error}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setError(null)
            setVersion((v) => v + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )
  }

  if (!countries) {
    return (
      <p className="text-sm text-muted-foreground">Loading 5SIM's countries…</p>
    )
  }

  return (
    <div className="space-y-3" role="group" aria-label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search countries"
          placeholder="Search countries"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-56"
        />
        <span
          className={cn(
            "text-xs tabular-nums",
            atLimit ? "font-medium text-destructive" : "text-muted-foreground"
          )}
        >
          {value.length} of {max} selected
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={value.length === 0}
          onClick={() => onChange([])}
        >
          Clear
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true)
            setVersion((v) => v + 1)
          }}
        >
          {refreshing ? "Refreshing…" : "Refresh list"}
        </Button>
      </div>
      <div className="grid max-h-72 gap-x-4 gap-y-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.length === 0 && (
          <p className="text-sm text-muted-foreground">No country matches.</p>
        )}
        {shown.map((c) => {
          const on = value.includes(c.code)
          return (
            <div key={c.code} className="flex items-center gap-2.5">
              <Checkbox
                label={c.name}
                checked={on}
                disabled={!on && atLimit}
                onCheckedChange={(next) => toggle(c.code, next)}
              />
              <span className="text-[13px]">
                {c.name}
                {c.iso && (
                  <span className="ml-1.5 text-[11px] text-muted-foreground">
                    {c.iso}
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Only ticked countries are synced and shown to customers. Saving
        refreshes the catalogue; new countries appear within a few minutes.
      </p>
    </div>
  )
}

/* ---------------------------------- Tags ----------------------------------- */

function TagsEditor({
  editor,
  value,
  onChange,
  label,
  invalid,
}: {
  editor: Extract<FieldEditor, { kind: "tags" }>
  value: unknown[]
  onChange: (v: unknown[]) => void
  label: string
  invalid: boolean
}) {
  const [draft, setDraft] = React.useState("")
  const tags = value.map(asText)

  const commit = (raw: string) => {
    const parts = raw
      .split(/[\s,;]+/)
      .map((p) => (editor.lower ? p.toLowerCase() : p).trim())
      .filter(Boolean)
      .filter((p) => !editor.numeric || /^\d+$/.test(p))
    if (!parts.length) {
      setDraft("")
      return
    }
    let next = [...tags]
    for (const p of parts) if (!next.includes(p)) next.push(p)
    if (editor.numeric) {
      next = next.sort((a, b) => Number(a) - Number(b))
    } else if (editor.sort) {
      next = next.sort()
    }
    onChange(editor.numeric ? next.map(Number) : next)
    setDraft("")
  }

  const remove = (tag: string) => {
    const next = tags.filter((t) => t !== tag)
    onChange(editor.numeric ? next.map(Number) : next)
  }

  return (
    <div className="space-y-2">
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {tags.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border bg-muted py-0.5 pr-1 pl-2.5 text-[13px]"
            >
              {tag}
              {editor.suffix ? ` ${editor.suffix}` : ""}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => remove(tag)}
                className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label={`Add to ${label}`}
          value={draft}
          aria-invalid={invalid}
          inputMode={editor.numeric ? "numeric" : undefined}
          placeholder={editor.placeholder ?? "Type a value and press Enter"}
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              commit(draft)
            } else if (e.key === "Backspace" && !draft && tags.length) {
              remove(tags[tags.length - 1])
            }
          }}
          onBlur={() => commit(draft)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text")
            if (/[\s,;]/.test(pasted.trim())) {
              e.preventDefault()
              commit(draft + pasted)
            }
          }}
        />
        <Button
          variant="outline"
          onClick={() => commit(draft)}
          disabled={!draft.trim()}
        >
          <Plus /> Add
        </Button>
      </div>
    </div>
  )
}

/* ---------------------------------- Lines ---------------------------------- */

function RowTools({
  index,
  count,
  onMove,
  onRemove,
  what,
}: {
  index: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
  what: string
}) {
  return (
    <div className="flex shrink-0 items-center">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Move ${what} up`}
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Move ${what} down`}
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Remove ${what}`}
        onClick={onRemove}
        className="hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  )
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function LinesEditor({
  editor,
  value,
  onChange,
  label,
  invalid,
}: {
  editor: Extract<FieldEditor, { kind: "lines" }>
  value: string[]
  onChange: (v: string[]) => void
  label: string
  invalid: boolean
}) {
  const refs = React.useRef<(HTMLInputElement | null)[]>([])
  const focusLast = React.useRef(false)

  React.useEffect(() => {
    if (!focusLast.current) return
    focusLast.current = false
    refs.current[value.length - 1]?.focus()
  }, [value.length])

  const add = () => {
    focusLast.current = true
    onChange([...value, ""])
  }

  return (
    <div className="space-y-2" role="group" aria-label={label}>
      {value.map((line, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input
            ref={(el) => {
              refs.current[i] = el
            }}
            aria-label={`${label} ${i + 1}`}
            value={line}
            aria-invalid={invalid}
            placeholder={editor.placeholder}
            onChange={(e) =>
              onChange(value.map((x, j) => (j === i ? e.target.value : x)))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                add()
              }
            }}
          />
          <RowTools
            index={i}
            count={value.length}
            what={`item ${i + 1}`}
            onMove={(to) => onChange(move(value, i, to))}
            onRemove={() => onChange(value.filter((_, j) => j !== i))}
          />
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={add}>
        <Plus /> {editor.addLabel}
      </Button>
    </div>
  )
}

/* --------------------------------- Records --------------------------------- */

function RecordsEditor({
  editor,
  value,
  onChange,
  label,
  invalid,
}: {
  editor: Extract<FieldEditor, { kind: "records" }>
  value: Record<string, unknown>[]
  onChange: (v: Record<string, unknown>[]) => void
  label: string
  invalid: boolean
}) {
  // Items that existed when the editor opened keep their generated field as is.
  const [initialKeys] = React.useState(() => {
    const to = editor.slug?.to
    return new Set(to ? value.map((r) => asText(r[to])) : [])
  })

  const blank = () =>
    Object.fromEntries(editor.columns.map((c) => [c.name, c.lines ? [] : ""]))

  const setField = (i: number, col: RecordColumn, raw: string | string[]) => {
    const row = { ...value[i] }
    const prevLabel = editor.slug ? asText(row[editor.slug.from]) : ""
    row[col.name] = typeof raw === "string" ? applyCase(raw, col.case) : raw
    if (editor.slug && col.name === editor.slug.from) {
      const current = asText(row[editor.slug.to])
      const isNew = !initialKeys.has(current)
      if (isNew && (current === "" || current === slugify(prevLabel))) {
        row[editor.slug.to] = slugify(asText(raw))
      }
    }
    onChange(value.map((r, j) => (j === i ? row : r)))
  }

  return (
    <div className="space-y-3" role="group" aria-label={label}>
      {value.length === 0 && (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-[13px] text-muted-foreground">
          Nothing added yet.
        </p>
      )}
      {value.map((row, i) => (
        <div key={i} className="rounded-xl border bg-muted/30 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">
              {editor.itemLabel} {i + 1}
            </span>
            <RowTools
              index={i}
              count={value.length}
              what={`${editor.itemLabel.toLowerCase()} ${i + 1}`}
              onMove={(to) => onChange(move(value, i, to))}
              onRemove={() => onChange(value.filter((_, j) => j !== i))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {editor.columns.map((col) => (
              <label
                key={col.name}
                className={cn(
                  "block space-y-1",
                  (col.lines || col.wide) && "sm:col-span-2"
                )}
              >
                <span className="text-xs font-medium text-muted-foreground">
                  {col.label}
                </span>
                {col.lines ? (
                  <Textarea
                    value={asList(row[col.name]).map(asText).join("\n")}
                    placeholder={col.placeholder}
                    aria-invalid={invalid}
                    spellCheck={false}
                    rows={Math.min(
                      Math.max(asList(row[col.name]).length, 3),
                      10
                    )}
                    onChange={(e) =>
                      setField(i, col, e.target.value.split("\n"))
                    }
                  />
                ) : (
                  <Input
                    value={asText(row[col.name])}
                    placeholder={col.placeholder}
                    aria-invalid={invalid}
                    autoComplete="off"
                    onChange={(e) => setField(i, col, e.target.value)}
                  />
                )}
              </label>
            ))}
          </div>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => onChange([...value, blank()])}
      >
        <Plus /> {editor.addLabel}
      </Button>
    </div>
  )
}
