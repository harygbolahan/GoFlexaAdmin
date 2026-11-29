# GoFlexa Admin

Admin console for the GoFlexa marketplace. React 19, TypeScript, Vite, Tailwind v4, Base UI and React Router.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm run lint
```

**Sign-in, the dashboard and users are live; the other pages are still mock.** Authentication (sign-in, 2FA, password reset, session, the Profile page's Password and Two-factor sections), the Dashboard (`GET /admin/dashboard`, plus `/admin/dashboard/supplier-balances` and `/admin/audit-logs` for admins) and Users (`/admin/users/*`, `/admin/wallets/{user}`, and the orders and deposits lists filtered by user) talk to `GoFlexaBackend` at `VITE_API_URL` (default: the live API, `https://server.goflexa.co/api/v1`). Every other page shows sample data from `src/data/`, and its actions are fake requests that show a toast. The data shapes mirror the backend's admin resources, so wiring a page means swapping its `src/data` import for an API call (`src/lib/api/`).

## Pages

Every screen is its own route (`src/App.tsx`). Detail screens open from the lists.

| Area | Routes |
| --- | --- |
| Sign-in | `/login`, `/login/two-factor`, `/forgot-password`, `/reset-password`, `/setup-2fa` (forced while staff 2FA is required and off) |
| Dashboard | `/` |
| Reports | `/reports/profit`, `/reports/users` (visitors, new users, logins) |
| Orders | `/orders`, `/orders/:uuid` |
| Deposits and wallets | `/deposits`, `/deposits/:id`, `/wallets` |
| Users | `/users`, `/users/:id` (overview), `/users/:id/wallet`, `/orders`, `/deposits`, `/audit` |
| Support | `/support`, `/support/:uuid`, `/accounts/replacements` |
| Suppliers | `/providers` |
| Boosting | `/boosting/panels`, `/boosting/panels/:id`, `/boosting/services` |
| Data | `/data/plans`, `/data/networks`, `/data/mappings` |
| eSIM | `/esim/packages` |
| Logs & accounts | `/accounts/listings`, `/accounts/categories`, `/accounts/category-mappings` |
| Pricing | `/pricing/markups`, `/pricing/overrides`, `/pricing/fx-rates` |
| Settings | `/settings`, `/settings/:group` (brand, features, payments, wallet, limits, tiers, numbers, boosting, data, esim, accounts, orders, referrals, support, auth, devapi, mail, telegram) |
| System | `/audit-logs`, `/notifications`, `/profile` |
| Other | `/lab` (toast and modal showcase, not in the menu), 403 and 404 pages |

## Authentication and roles

`src/auth/auth.tsx`, over the shared `/api/v1/auth` endpoints. Sign in with a staff account's email or username (locally: `dev_admin` / `dev_assistant`, password `password`). A customer account is refused and its token revoked. The token is kept in `localStorage` under `goflexa.admin.token` and lasts `auth.staff_token_ttl_hours` (12 by default); a 401 returns to the sign-in page. While `auth.require_staff_2fa` is on (the default), a staff account without 2FA can only open `/setup-2fa` until it turns 2FA on.

The role comes from the account (`roles.is_admin` / `roles.is_assistant`):

- **Admin** sees everything.
- **Assistant** mirrors the backend's `staff` role: orders, deposits, wallets, users, support tickets and replacements. Admin-only pages (suppliers, catalogues, pricing, settings, audit log) are hidden from the menu and show a 403 page by URL. Refund, complete, re-verify and wallet adjustments are hidden from assistants too.

## Where things live

- `src/data/` mock data, one file per backend domain (`users`, `orders`, `finance`, `catalog`, `support`, `settings`, `dashboard`) plus shared helpers in `common.ts`.
- `src/pages/` one folder per area.
- `src/components/ui/` shared pieces: `data-table` (search, sort, paging), `page` (header, sub-tabs, detail lists), `form-dialog` and `reason-dialog` (create/edit and confirm-with-reason forms), `status` (every status badge), plus `kit`, `modal`, `toast`.
- `src/lib/hooks.ts` `useMockAction` (the fake request every action goes through), `useCopy`, `usePageTitle`.

## Branding (shared with the user app)

- **Fonts:** Satoshi for text and Clash Display for headings, loaded from `public/fonts` in `src/index.css`.
- **Colours:** the brand orange `#FE6303`, peach `#FFB288` and the charcoal scale are CSS variables in `src/index.css` (light and dark). Change them there; every component reads the tokens.
- **Logo:** `public/brand`. Use `<BrandLogo />` (follows the theme) or `<BrandLogo variant="dark" />` on fixed dark backgrounds.
- **Dark mode:** `class="dark"` on `<html>`, managed by `ThemeProvider`. Press `d` to toggle.

## Custom toast and modals

- **Toasts** (`src/components/ui/toast.tsx`): `const toast = useToast()` then `toast.success(...)`, `.error`, `.warning`, `.info`, `.loading`, `.update(id, ...)`, `.promise(...)`, `.show({ action, duration })`, `.dismiss()`.
- **Modals** (`src/components/ui/modal.tsx`): `<Modal>` for centred dialogs (`size`) and slide-over panels (`side="right"`); `const confirm = useConfirm()` for promise-based confirms with `tone`, `requireText` (type to confirm) and an async `onConfirm`.

The providers are mounted in `src/main.tsx`.
