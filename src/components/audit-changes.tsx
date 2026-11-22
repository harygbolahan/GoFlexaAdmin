import { humanize } from "@/data/common"

/**
 * An audit entry's `changes` as the backend stores them: each field is either
 * {old, new} or a plain value (e.g. a reason). Shows the first change, with
 * the rest in a tooltip.
 */

type Change = { old: unknown; new: unknown } | unknown

const isPair = (v: Change): v is { old: unknown; new: unknown } =>
  typeof v === "object" && v !== null && "old" in v && "new" in v

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty"
  if (typeof value === "boolean") return value ? "yes" : "no"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

function line(field: string, value: Change): string {
  const label = humanize(field)
  return isPair(value)
    ? `${label}: ${show(value.old)} → ${show(value.new)}`
    : `${label}: ${show(value)}`
}

export function AuditChanges({
  changes,
}: {
  changes: Record<string, unknown> | null
}) {
  const entries = Object.entries(changes ?? {})
  if (entries.length === 0)
    return <span className="text-muted-foreground">—</span>

  const [field, value] = entries[0]
  return (
    <span
      className="text-[13px]"
      title={entries.map(([f, v]) => line(f, v)).join("\n")}
    >
      <span className="text-muted-foreground">{humanize(field)}: </span>
      {isPair(value) ? (
        <>
          {show(value.old)} →{" "}
          <strong className="font-semibold">{show(value.new)}</strong>
        </>
      ) : (
        <strong className="font-semibold">{show(value)}</strong>
      )}
      {entries.length > 1 && (
        <span className="text-muted-foreground">
          {" "}
          +{entries.length - 1} more
        </span>
      )}
    </span>
  )
}
