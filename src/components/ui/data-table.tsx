import * as React from "react"
import { useNavigate } from "react-router-dom"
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
import { Card, Checkbox, Input, Select } from "@/components/ui/kit"
import { EmptyState } from "@/components/ui/page"
import { cn } from "@/lib/utils"

export interface Column<T> {
  id: string
  header: React.ReactNode
  cell: (row: T) => React.ReactNode
  /** Makes the column sortable in the browser. */
  sortValue?: (row: T) => string | number
  /** Server-paged tables only: the server sort key this column's header picks. */
  serverSort?: string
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
  /**
   * Server paging. Rows are shown as given (one page), the footer follows
   * the server's meta, and headers with `serverSort` pick a server sort;
   * clicking the active one again goes back to the default order.
   */
  server?: ServerPaging
  /**
   * Below the md breakpoint, show each row as this card instead of the
   * table (which then appears from md up). Row actions are not added to the
   * card: put them in it yourself.
   */
  mobileCard?: (row: T) => React.ReactNode
  /**
   * Row checkboxes. The header box selects or clears the rows on this page;
   * `bar` is shown above the table while anything is selected.
   */
  selection?: RowSelection
  /**
   * Clicking anywhere on a row (outside its links, buttons and boxes) opens
   * this page; Ctrl/⌘-click or middle-click opens it in a new tab. A row
   * with no page of its own gives undefined.
   */
  rowHref?: (row: T) => string | undefined
}

/** Rows-per-page choices in every table footer. */
export const PER_PAGE_OPTIONS = [25, 50, 100] as const

const PER_PAGE_KEY = "goflexa.admin.perPage"

function storedPerPage(fallback: number): number {
  try {
    const n = Number(localStorage.getItem(PER_PAGE_KEY))
    return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : fallback
  } catch {
    return fallback
  }
}

/**
 * The admin's rows-per-page choice, shared by every table and kept between
 * visits. Server-paged lists send it as per_page.
 */
export function usePerPage(fallback = 25): [number, (n: number) => void] {
  const [perPage, setPerPage] = React.useState(() => storedPerPage(fallback))
  const update = React.useCallback((n: number) => {
    setPerPage(n)
    try {
      localStorage.setItem(PER_PAGE_KEY, String(n))
    } catch {
      /* storage unavailable: the choice lasts until reload */
    }
  }, [])
  return [perPage, update]
}

const INTERACTIVE =
  "a, button, input, select, textarea, label, [role=checkbox], [role=switch], [role=menuitem], [data-no-row-click]"

export interface RowSelection {
  selected: ReadonlySet<string | number>
  onChange: (next: Set<string | number>) => void
  /** Actions for the selected rows, e.g. bulk buttons. */
  bar?: (count: number) => React.ReactNode
}

export interface ServerPaging {
  page: number
  lastPage: number
  total: number
  perPage: number
  onPageChange: (page: number) => void
  /** Shows the rows-per-page picker; the page should reload with per_page. */
  onPerPageChange?: (perPage: number) => void
  sort?: string | null
  onSortChange?: (sort: string | null) => void
  loading?: boolean
}

export function DataTable<T>({
  rows,
  columns,
  getKey,
  pageSize = 25,
  initialSort,
  toolbar,
  actions,
  empty = { title: "Nothing here yet" },
  minWidth = 760,
  caption,
  server,
  mobileCard,
  selection,
  rowHref,
}: DataTableProps<T>) {
  const navigate = useNavigate()
  const [sort, setSort] = React.useState(initialSort ?? null)
  const [page, setPage] = React.useState(1)
  const [clientPerPage, setClientPerPage] = usePerPage(pageSize)
  const rowsPerPage = server ? pageSize : clientPerPage

  const openRow = (row: T, e: React.MouseEvent<HTMLTableRowElement>) => {
    if (!rowHref) return
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return
    if (window.getSelection()?.toString()) return
    const href = rowHref(row)
    if (!href) return
    if (e.ctrlKey || e.metaKey || e.button === 1) {
      window.open(href, "_blank", "noopener")
      return
    }
    navigate(href)
  }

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

  const pages = server
    ? Math.max(1, server.lastPage)
    : Math.max(1, Math.ceil(sorted.length / rowsPerPage))
  const safePage = server ? server.page : Math.min(page, pages)
  const pageRows = server
    ? rows
    : sorted.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)
  const total = server ? server.total : sorted.length
  const perPage = server ? server.perPage : rowsPerPage
  const goTo = (p: number) => (server ? server.onPageChange(p) : setPage(p))

  const pageKeys = pageRows.map(getKey)
  const selectedOnPage = selection
    ? pageKeys.filter((k) => selection.selected.has(k)).length
    : 0
  const togglePage = (on: boolean) => {
    if (!selection) return
    const next = new Set(selection.selected)
    for (const k of pageKeys) {
      if (on) next.add(k)
      else next.delete(k)
    }
    selection.onChange(next)
  }
  const toggleRow = (key: string | number, on: boolean) => {
    if (!selection) return
    const next = new Set(selection.selected)
    if (on) next.add(key)
    else next.delete(key)
    selection.onChange(next)
  }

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
          onChangeCapture={() => !server && setPage(1)}
        >
          {toolbar}
        </div>
      )}

      {selection && selection.selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 border-b bg-primary/5 px-4 py-2.5 text-sm">
          <span className="font-medium">
            {selection.selected.size} selected
          </span>
          {selection.bar?.(selection.selected.size)}
          <button
            type="button"
            onClick={() => selection.onChange(new Set())}
            className="ml-auto text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Clear selection
          </button>
        </div>
      )}

      {mobileCard && pageRows.length > 0 && (
        <ul
          aria-label={caption}
          className={cn(
            "divide-y transition-opacity md:hidden",
            server?.loading && "opacity-60"
          )}
        >
          {pageRows.map((row) => (
            <li key={getKey(row)} className="p-4">
              {mobileCard(row)}
            </li>
          ))}
        </ul>
      )}

      <div
        className={cn(
          "relative scrollbar-thin overflow-x-auto",
          mobileCard && "hidden md:block"
        )}
      >
        <table className="w-full text-sm" style={{ minWidth }}>
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {selection && (
                <th scope="col" className="w-10 py-2.5 pr-0 pl-4">
                  <Checkbox
                    label="Select every row on this page"
                    checked={
                      pageKeys.length > 0 && selectedOnPage === pageKeys.length
                    }
                    indeterminate={
                      selectedOnPage > 0 && selectedOnPage < pageKeys.length
                    }
                    onCheckedChange={(on) => togglePage(on)}
                  />
                </th>
              )}
              {columns.map((c) => {
                const serverSortable = Boolean(server && c.serverSort)
                const active = server
                  ? serverSortable && server.sort === c.serverSort
                  : sort?.id === c.id
                const dir = server ? "desc" : sort?.dir
                const Icon = !active
                  ? ArrowUpDown
                  : dir === "asc"
                    ? ArrowUp
                    : ArrowDown
                const sortable = server ? serverSortable : Boolean(c.sortValue)
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={
                      active
                        ? dir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      "px-4 py-2.5 font-medium",
                      c.align === "right" ? "text-right" : "text-left"
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() =>
                          server
                            ? server.onSortChange?.(
                                active ? null : (c.serverSort ?? null)
                              )
                            : toggleSort(c.id)
                        }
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
          <tbody
            className={cn(
              "divide-y transition-opacity",
              server?.loading && "opacity-60"
            )}
          >
            {pageRows.map((row) => (
              <tr
                key={getKey(row)}
                onClick={rowHref ? (e) => openRow(row, e) : undefined}
                onAuxClick={
                  rowHref ? (e) => e.button === 1 && openRow(row, e) : undefined
                }
                className={cn(
                  "transition-colors hover:bg-muted/40",
                  rowHref?.(row) && "cursor-pointer",
                  selection?.selected.has(getKey(row)) && "bg-primary/5"
                )}
              >
                {selection && (
                  <td className="w-10 py-3 pr-0 pl-4 align-middle">
                    <Checkbox
                      label="Select row"
                      checked={selection.selected.has(getKey(row))}
                      onCheckedChange={(on) => toggleRow(getKey(row), on)}
                    />
                  </td>
                )}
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
      </div>

      {pageRows.length === 0 && !(server?.loading && total === 0) && (
        <EmptyState
          icon={Inbox}
          title={empty.title}
          description={empty.description}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>
            {server?.loading && total === 0
              ? "Loading…"
              : total === 0
                ? "0 results"
                : `${(safePage - 1) * perPage + 1}-${Math.min((safePage - 1) * perPage + pageRows.length, total)} of ${total}`}
          </span>
          {(server ? server.onPerPageChange : total > PER_PAGE_OPTIONS[0]) && (
            <label className="flex items-center gap-2 text-xs">
              <span className="hidden sm:inline">Rows</span>
              <Select
                aria-label="Rows per page"
                value={String(perPage)}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (server) server.onPerPageChange?.(n)
                  else {
                    setClientPerPage(n)
                    setPage(1)
                  }
                }}
                className="h-8 w-20 pr-7 pl-2.5 text-xs"
              >
                {PER_PAGE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        {pages > 1 && (
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={safePage <= 1 || server?.loading}
              onClick={() => goTo(safePage - 1)}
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
              disabled={safePage >= pages || server?.loading}
              onClick={() => goTo(safePage + 1)}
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
