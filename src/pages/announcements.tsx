import { useSearchParams } from "react-router-dom"
import { Segmented } from "@/components/ui/kit"
import { BroadcastsPage } from "@/pages/broadcasts"
import { PopupsPanel } from "@/pages/popups"

type Tab = "announcements" | "popups"

/**
 * Announcements: the messages sent to customers (email, in-app, Telegram) and,
 * in their own tab, the popups shown over the dashboard.
 */
export function AnnouncementsPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get("tab") === "popups" ? "popups" : "announcements"

  return (
    <div className="space-y-6">
      <Segmented<Tab>
        label="Announcements section"
        value={tab}
        onChange={(next) =>
          setParams(next === "popups" ? { tab: "popups" } : {}, { replace: true })
        }
        options={[
          { value: "announcements", label: "Announcements" },
          { value: "popups", label: "Popups" },
        ]}
      />
      {tab === "popups" ? <PopupsPanel /> : <BroadcastsPage />}
    </div>
  )
}
