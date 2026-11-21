import * as React from "react"
import { AdminShell } from "@/components/layout/admin-shell"
import { OverviewSection } from "@/components/sections/overview"
import { OrdersSection } from "@/components/sections/orders"
import { UsersSection } from "@/components/sections/users"
import { PricingSection } from "@/components/sections/pricing"
import { LabSection } from "@/components/sections/lab"

export function App() {
  // The topbar search filters the orders table.
  const [ordersQuery, setOrdersQuery] = React.useState("")

  const handleSearch = (q: string) => {
    setOrdersQuery(q)
    document
      .getElementById("orders")
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <AdminShell onSearch={handleSearch}>
      <OverviewSection />
      <OrdersSection query={ordersQuery} onQueryChange={setOrdersQuery} />
      <UsersSection />
      <PricingSection />
      <LabSection />
    </AdminShell>
  )
}

export default App
