/**
 * Thin fetch wrapper for the GoFlexa API (admin panel).
 *
 * The backend answers with an envelope:
 *   success: {"success": true, "data": ..., "meta"?: {...}}
 *   error:   {"success": false, "message": "...", "code": "SNAKE_CASE", "errors"?: {field: [msg]}}
 * `api()` returns `data` on success and throws an `ApiError` otherwise.
 */

/** The live API. VITE_API_URL overrides it (e.g. http://localhost:8000/api/v1 for a local backend). */
const DEFAULT_API_URL = "https://server.goflexa.co/api/v1"

const BASE_URL = (
  import.meta.env.VITE_API_URL || DEFAULT_API_URL
).replace(/\/+$/, "")

/** Separate from the user app's key, so a customer sign-in in the same browser never leaks in. */
const TOKEN_KEY = "goflexa.admin.token"

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly errors: Record<string, string[]>
  /** Seconds, from the Retry-After header of a 429. */
  readonly retryAfter?: number

  constructor(
    message: string,
    code: string,
    status: number,
    errors: Record<string, string[]> = {},
    retryAfter?: number
  ) {
    super(message)
    this.name = "ApiError"
    this.code = code
    this.status = status
    this.errors = errors
    this.retryAfter = retryAfter
  }

  /** First validation message for a field, if any. */
  field(name: string): string | undefined {
    return this.errors[name]?.[0]
  }
}

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set(token: string) {
    try {
      localStorage.setItem(TOKEN_KEY, token)
    } catch {
      /* storage unavailable: the session lasts until reload */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

let onUnauthenticated: (() => void) | null = null

/** Called when a signed-in request comes back 401 (token expired or revoked). */
export function setUnauthenticatedHandler(handler: (() => void) | null) {
  onUnauthenticated = handler
}

let onTwoFactorRequired: (() => void) | null = null

/** Called when an admin endpoint answers 403 TWO_FACTOR_REQUIRED (staff 2FA is enforced and off). */
export function setTwoFactorRequiredHandler(handler: (() => void) | null) {
  onTwoFactorRequired = handler
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"
  /** JSON-encoded, except a FormData, which is sent as multipart (for file uploads). */
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  /** Send the stored token (default). Pass a string to use that token instead. */
  token?: boolean | string
  signal?: AbortSignal
  /** Extra request headers, e.g. Idempotency-Key. */
  headers?: Record<string, string>
}

function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`
  const minutes = Math.ceil(seconds / 60)
  return `${minutes} minute${minutes === 1 ? "" : "s"}`
}

/** Pagination info on list endpoints. */
export interface PageMeta {
  current_page: number
  per_page: number
  total: number
  last_page: number
  [key: string]: unknown
}

export interface Page<T> {
  data: T[]
  meta: PageMeta
}

export async function api<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  return (await request<T>(path, options)).data
}

/** For endpoints whose `meta` block carries more than paging, e.g. which settings changed. */
export async function apiWithMeta<T, M>(
  path: string,
  options: RequestOptions = {}
): Promise<{ data: T; meta: Partial<M> }> {
  const { data, meta } = await request<T>(path, options)
  return { data, meta: (meta as Partial<M> | undefined) ?? {} }
}

/** For paginated endpoints: the items and the `meta` block. */
export async function apiPage<T>(
  path: string,
  options: RequestOptions = {}
): Promise<Page<T>> {
  const { data, meta } = await request<T[]>(path, options)
  return {
    data: data ?? [],
    meta: (meta as PageMeta | undefined) ?? {
      current_page: 1,
      per_page: 0,
      total: 0,
      last_page: 1,
    },
  }
}

async function request<T>(
  path: string,
  {
    method = "GET",
    body,
    query,
    token = true,
    signal,
    headers: extraHeaders,
  }: RequestOptions = {}
): Promise<{ data: T; meta?: unknown }> {
  const url = new URL(BASE_URL + path)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null)
      url.searchParams.set(key, String(value))
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...extraHeaders,
  }
  // FormData (file uploads) sets its own multipart Content-Type with the boundary.
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm)
    headers["Content-Type"] = "application/json"

  const bearer =
    typeof token === "string" ? token : token ? tokenStore.get() : null
  if (bearer) headers.Authorization = `Bearer ${bearer}`

  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers,
      body:
        body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError(
      "We can't reach the server. Check your connection and try again.",
      "NETWORK_ERROR",
      0
    )
  }

  const payload = (await res.json().catch(() => null)) as {
    success?: boolean
    data?: T
    meta?: unknown
    message?: string
    code?: string
    errors?: Record<string, string[]>
  } | null

  if (res.ok && payload?.success !== false)
    return { data: payload?.data as T, meta: payload?.meta }

  const retryAfter = Number(res.headers.get("Retry-After")) || undefined
  let message = payload?.message ?? `Request failed (${res.status}).`
  if (res.status === 429 && retryAfter) {
    message = `Too many attempts. Please try again in ${formatWait(retryAfter)}.`
  }

  const error = new ApiError(
    message,
    payload?.code ?? "HTTP_" + res.status,
    res.status,
    payload?.errors ?? {},
    retryAfter
  )

  if (res.status === 401 && error.code === "UNAUTHENTICATED" && bearer) {
    onUnauthenticated?.()
  }

  if (res.status === 403 && error.code === "TWO_FACTOR_REQUIRED" && bearer) {
    onTwoFactorRequired?.()
  }

  throw error
}

/** A message fit for a toast. */
export function errorMessage(
  err: unknown,
  fallback = "Something went wrong"
): string {
  if (err instanceof ApiError) {
    // Laravel's summary reads "X (and 2 more errors)"; the first message is enough.
    if (err.code === "VALIDATION_FAILED")
      return Object.values(err.errors)[0]?.[0] ?? err.message
    return err.message
  }
  return err instanceof Error ? err.message : fallback
}

/**
 * Splits a validation error into the fields a form shows. Returns null when the
 * error isn't a validation error, so the caller can toast it instead.
 */
export function fieldErrors<F extends string>(
  err: unknown,
  map: Record<string, F>
): Partial<Record<F, string>> | null {
  if (!(err instanceof ApiError) || err.code !== "VALIDATION_FAILED")
    return null
  const out: Partial<Record<F, string>> = {}
  for (const [apiField, messages] of Object.entries(err.errors)) {
    const field = map[apiField]
    if (field && !out[field]) out[field] = messages[0]
  }
  return Object.keys(out).length ? out : null
}
