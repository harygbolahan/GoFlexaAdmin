import { Navigate, Route, Routes } from "react-router-dom"
import { GuestOnly, RequireAdmin, RequireAuth } from "@/auth/auth"
import { AdminLayout } from "@/components/layout/admin-layout"
import { AuthLayout } from "@/pages/auth/auth-layout"
import { LoginPage } from "@/pages/auth/login"
import { TwoFactorPage } from "@/pages/auth/two-factor"
import { SetupTwoFactorPage } from "@/pages/auth/setup-two-factor"
import {
  ForgotPasswordPage,
  ResetPasswordPage,
} from "@/pages/auth/password-reset"
import { NotFoundPage } from "@/pages/errors"
import { DashboardPage } from "@/pages/dashboard"
import { OrdersListPage } from "@/pages/orders/orders-list"
import { OrderDetailPage } from "@/pages/orders/order-detail"
import { UsersListPage } from "@/pages/users/users-list"
import { UserDetailLayout, UserOverviewPage } from "@/pages/users/user-detail"
import {
  UserAuditPage,
  UserEarlierHistoryPage,
  UserDepositsPage,
  UserOrdersPage,
  UserWalletPage,
} from "@/pages/users/user-tabs"
import { DepositDetailPage, DepositsListPage } from "@/pages/deposits/deposits"
import { WalletsPage } from "@/pages/deposits/wallets"
import { WebhooksPage } from "@/pages/deposits/webhooks"
import { TicketsListPage } from "@/pages/support/tickets"
import { TicketDetailPage } from "@/pages/support/ticket-detail"
import { ReplacementsPage } from "@/pages/support/replacements"
import { ReplacementDetailPage } from "@/pages/support/replacement-detail"
import { ApiAccessPage } from "@/pages/api-access"
import { ImportsPage } from "@/pages/imports"
import { ProviderDetailPage } from "@/pages/providers/provider-detail"
import { ProvidersPage } from "@/pages/providers/providers"
import {
  PanelDetailPage,
  PanelsPage,
  ServicesPage,
} from "@/pages/boosting/boosting"
import {
  DataMappingsPage,
  DataNetworksPage,
  DataPlansPage,
} from "@/pages/data/data"
import { EsimPackagesPage } from "@/pages/esim/packages"
import {
  AccountCategoriesPage,
  CategoryMappingsPage,
  ListingsPage,
} from "@/pages/accounts/accounts"
import { FxRatesPage } from "@/pages/pricing/fx-rates"
import { MarkupsPage } from "@/pages/pricing/markups"
import { OverridesPage } from "@/pages/pricing/overrides"
import { SettingsGroupPage, SettingsIndexPage } from "@/pages/settings/settings"
import { AuditLogsPage } from "@/pages/audit-logs"
import { QueuesPage } from "@/pages/queues"
import { NotificationsPage } from "@/pages/notifications"
import { ProfilePage } from "@/pages/profile"
import { LabPage } from "@/pages/lab"
import { LedgerPage } from "@/pages/deposits/ledger"
import { ProfitPage } from "@/pages/reports/profit"
import { TrafficPage } from "@/pages/reports/users"
import { AnnouncementsPage } from "@/pages/announcements"
import { EmailTemplatesPage } from "@/pages/email-templates"
import { NumberCataloguePage } from "@/pages/numbers/catalogue"
import { BannersPage } from "@/pages/banners"
import { TutorialsPage } from "@/pages/tutorials"
import { AirtimePage, VtuEndpointsPage } from "@/pages/data/airtime"

/**
 * Every screen is its own route. Pages that need the backend's `admin` role
 * sit under <RequireAdmin>; assistants get a 403 page there.
 */
export function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/two-factor" element={<TwoFactorPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth />}>
        {/* Only reachable while staff 2FA is enforced and off for this account. */}
        <Route element={<AuthLayout />}>
          <Route path="/setup-2fa" element={<SetupTwoFactorPage />} />
        </Route>

        <Route element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />

          {/* Staff (admins and assistants) */}
          <Route path="orders" element={<OrdersListPage />} />
          <Route path="orders/:uuid" element={<OrderDetailPage />} />
          <Route path="users" element={<UsersListPage />} />
          <Route path="users/:id" element={<UserDetailLayout />}>
            <Route index element={<UserOverviewPage />} />
            <Route path="wallet" element={<UserWalletPage />} />
            <Route path="orders" element={<UserOrdersPage />} />
            <Route path="deposits" element={<UserDepositsPage />} />
            <Route path="audit" element={<UserAuditPage />} />
            <Route path="earlier" element={<UserEarlierHistoryPage />} />
          </Route>
          <Route path="deposits" element={<DepositsListPage />} />
          <Route path="deposits/:id" element={<DepositDetailPage />} />
          <Route path="wallets" element={<WalletsPage />} />
          <Route path="ledger" element={<LedgerPage />} />
          <Route path="support" element={<TicketsListPage />} />
          <Route path="support/:uuid" element={<TicketDetailPage />} />
          <Route path="accounts/replacements" element={<ReplacementsPage />} />
          <Route path="accounts/replacements/:id" element={<ReplacementDetailPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="lab" element={<LabPage />} />

          {/* Admins only */}
          <Route element={<RequireAdmin />}>
            <Route path="providers" element={<ProvidersPage />} />
            <Route path="providers/:id" element={<ProviderDetailPage />} />
            <Route path="reports/profit" element={<ProfitPage />} />
            <Route path="reports/users" element={<TrafficPage />} />
            <Route path="api-access" element={<ApiAccessPage />} />
            <Route path="imports" element={<ImportsPage />} />
            <Route path="announcements" element={<AnnouncementsPage />} />
            <Route path="email-templates" element={<EmailTemplatesPage />} />
            <Route path="numbers" element={<NumberCataloguePage />} />
            <Route path="banners" element={<BannersPage />} />
            <Route path="tutorials" element={<TutorialsPage />} />
            <Route path="deposits/webhooks" element={<WebhooksPage />} />

            <Route
              path="boosting"
              element={<Navigate to="/boosting/panels" replace />}
            />
            <Route path="boosting/panels" element={<PanelsPage />} />
            <Route path="boosting/panels/:id" element={<PanelDetailPage />} />
            <Route path="boosting/services" element={<ServicesPage />} />

            <Route
              path="data"
              element={<Navigate to="/data/plans" replace />}
            />
            <Route path="data/plans" element={<DataPlansPage />} />
            <Route path="data/airtime" element={<AirtimePage />} />
            <Route path="data/endpoints" element={<VtuEndpointsPage />} />
            <Route path="data/networks" element={<DataNetworksPage />} />
            <Route path="data/mappings" element={<DataMappingsPage />} />

            <Route
              path="esim"
              element={<Navigate to="/esim/packages" replace />}
            />
            <Route path="esim/packages" element={<EsimPackagesPage />} />

            <Route
              path="accounts"
              element={<Navigate to="/accounts/listings" replace />}
            />
            <Route path="accounts/listings" element={<ListingsPage />} />
            <Route
              path="accounts/categories"
              element={<AccountCategoriesPage />}
            />
            <Route
              path="accounts/category-mappings"
              element={<CategoryMappingsPage />}
            />

            <Route
              path="pricing"
              element={<Navigate to="/pricing/markups" replace />}
            />
            <Route path="pricing/markups" element={<MarkupsPage />} />
            <Route path="pricing/overrides" element={<OverridesPage />} />
            <Route path="pricing/fx-rates" element={<FxRatesPage />} />

            <Route path="settings" element={<SettingsIndexPage />} />
            <Route path="settings/:group" element={<SettingsGroupPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
            <Route path="queues" element={<QueuesPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
