import * as React from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, Input } from "@/components/ui/kit"
import { EmptyState } from "@/components/ui/page"
import { cn } from "@/lib/utils"

export interface Column<T> {
  id: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  /** Makes the column sortable. */
  sortValue?: (row: T) => string | number
  className?: string
  align?: "left" | "right"
}

interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  getKey: (row: T) => string | number
  pageSize?: number
  initialSort?: { id: string; dir: "asc" | "desc" }
  /** Search and filters, rendered above the table. */
  toolbar?: React.ReactNode
  /** Row menu (usually a DropdownMenu). */
  actions?: (row: T) => React.ReactNode
  empty?: { title: string; description?: string }
  /** Minimum table width before it scrolls sideways. */
  minWidth?: number
  caption?: string
}

export function DataTable<T>({
  rows,
  columns,
  getKey,
  pageSize = 10,
  initialSort,
  toolbar,
  actions,
  empty = { title: "Nothing here yet" },
  minWidth = 760,
  caption,
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState(initialSort ?? null)
  const [page, setPage] = React.useState(1)

  const sorted = React.useMemo(() => {
    if (!sort) return rows
    const col = columns.find((c) => c.id === sort.id)
    if (!col?.sortValue) return rows
    const get = col.sortValue
    const dir = sort.dir === "asc" ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = get(a)
      const bv = get(b)
      return (av < bv ? -1 : av > bv ? 1 : 0) * dir
    })
  }, [rows, columns, sort])

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pages)
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)

  const toggleSort = (id: string) => {
    setSort((s) =>
      s?.id === id
        ? { id, dir: s.dir === "asc" ? "desc" : "asc" }
        : { id, dir: "asc" }
    )
    setPage(1)
  }

  return (
    <Card className="overflow-hidden">
      {toolbar && (
        <div
          className="flex flex-wrap items-center gap-2.5 border-b p-3.5 sm:p-4"
          onChangeCapture={() => setPage(1)}
        >
          {toolbar}
        </div>
      )}

      <div className="relative scrollbar-thin overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth }}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {columns.map((c) => {
                const active = sort?.id === c.id
                const Icon = !active
                  ? ArrowUpDown
                  : sort?.dir === "asc"
                    ? ArrowUp
                    : ArrowDown
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={
                      active
                        ? sort?.dir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      "px-4 py-2.5 font-medium",
                      c.align === "right" ? "text-right" : "text-left"
                    )}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(c.id)}
                        className="inline-flex items-center gap-1.5 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        {c.header}
                        <Icon
                          className={cn("size-3.5", !active && "opacity-40")}
                        />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                )
              })}
              {actions && (
                <th scope="col" className="w-12 px-4 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y">
            {pageRows.map((row) => (
              <tr
                key={getKey(row)}
                className="transition-colors hover:bg-muted/40"
              >
                {columns.map((c) => (
                  <td
                    key={c.id}
                    className={cn(
                      "px-4 py-3 align-middle",
                      c.align === "right" && "text-right",
                      c.className
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
                {actions && (
                  <td className="px-4 py-3 text-right">{actions(row)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {pageRows.length === 0 && (
          <EmptyState
            icon={Inbox}
            title={empty.title}
            description={empty.description}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
        <span>
          {sorted.length === 0
            ? "0 results"
            : `${(safePage - 1) * pageSize + 1}-${Math.min(safePage * pageSize, sorted.length)} of ${sorted.length}`}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="min-w-16 text-center">
              Page {safePage} / {pages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={safePage >= pages}
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  label?: string
}) {
  return (
    <div className="relative min-w-52 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className="pl-9"
      />
    </div>
  )
}
