import * as React from "react"
import { useToast } from "@/components/ui/toast"
import { wait } from "@/data/common"

/** Sets the browser tab title for a page. */
export function usePageTitle(title: string, enabled = true) {
  React.useEffect(() => {
    if (enabled) document.title = `${title} · GoFlexa Admin`
  }, [title, enabled])
}

/**
 * Runs a fake request: shows a loading toast, waits, then reports success.
 * Every mutating action in this mock UI goes through it, so wiring the real
 * API later means replacing the body of `run`.
 */
export function useMockAction() {
  const toast = useToast()
  return React.useCallback(
    (messages: { loading: string; success: string; error?: string }) =>
      toast.promise(wait(900), {
        loading: messages.loading,
        success: messages.success,
        error: messages.error ?? "Something went wrong",
      }),
    [toast]
  )
}

/** Copies text and tells the admin. */
export function useCopy() {
  const toast = useToast()
  return React.useCallback(
    async (text: string, label = "Copied") => {
      try {
        await navigator.clipboard.writeText(text)
        toast.success(label, "It is on your clipboard.")
      } catch {
        toast.error("Could not copy", "Your browser blocked clipboard access.")
      }
    },
    [toast]
  )
}
