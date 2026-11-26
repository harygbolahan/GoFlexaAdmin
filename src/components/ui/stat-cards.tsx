import * as React from "react"
import { ApproxLocal } from "@/components/approx-local"
import { Card } from "@/components/ui/kit"
import { cn } from "@/lib/utils"

export interface StatCardItem {
  label: string
  value: string
  note: string
  /** The value as a USD number, to show its approximate naira beside it. */
  usd?: number
  icon: React.ElementType
  tone?: "default" | "warning"
}

/**
 * The row of summary cards above a list (two per row on phones, four on
 * desktop). Pass null while loading to show placeholders.
 */
export function StatCards({
  items,
  placeholders = 4,
}: {
  items: StatCardItem[] | null
  placeholders?: number
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items
        ? items.map((c) => (
            <Card key={c.label} className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-muted-foreground">
                  {c.label}
                </span>
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg",
                    c.tone === "warning"
                      ? "bg-warning/14 text-warning"
                      : "bg-primary/10 text-primary"
                  )}
                >
                  <c.icon className="size-4" />
                </span>
              </div>
              <p className="mt-3 truncate font-heading text-2xl font-semibold tabular-nums">
                {c.value}
              </p>
              {c.usd !== undefined && (
                <ApproxLocal
                  usd={c.usd}
                  className="block truncate text-xs text-muted-foreground"
                />
              )}
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {c.note}
              </p>
            </Card>
          ))
        : Array.from({ length: placeholders }, (_, i) => (
            <div
              key={i}
              className="h-[118px] animate-pulse rounded-2xl border bg-muted/40"
            />
          ))}
    </div>
  )
}
