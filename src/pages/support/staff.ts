import * as React from "react"
import { useAuth } from "@/auth/auth"
import { listUsers } from "@/lib/api/users"

export interface StaffMember {
  id: number
  username: string
  name: string
  role: "admin" | "assistant"
}

let cache: Promise<StaffMember[]> | null = null

/** Admins and assistants, for the assign menu. Loaded once per page load. */
function loadStaff(): Promise<StaffMember[]> {
  cache ??= Promise.all([
    listUsers({ role: "admin", per_page: 100 }),
    listUsers({ role: "assistant", per_page: 100 }),
  ])
    .then(([admins, assistants]) =>
      [...admins.data, ...assistants.data]
        .filter((u) => !u.deleted_at)
        .map((u) => ({
          id: u.id,
          username: u.username,
          name: u.full_name || u.username,
          role: u.roles.is_admin ? ("admin" as const) : ("assistant" as const),
        }))
        .sort((a, b) => a.name.localeCompare(b.name))
    )
    .catch((err) => {
      cache = null
      throw err
    })
  return cache
}

/** The staff list and the signed-in member's id (matched by username). */
export function useStaff() {
  const { user } = useAuth()
  const [staff, setStaff] = React.useState<StaffMember[] | null>(null)
  React.useEffect(() => {
    let live = true
    loadStaff()
      .then((s) => live && setStaff(s))
      .catch(() => live && setStaff([]))
    return () => {
      live = false
    }
  }, [])
  const me = staff?.find((s) => s.username === user?.username) ?? null
  return { staff, me }
}
