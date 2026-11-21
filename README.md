# GoFlexa Admin

Admin console for the GoFlexa marketplace. React 19, TypeScript, Vite, Tailwind v4, Base UI and React Router.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm run lint
```

**Everything here is mock.** Pages show sample data from `src/data/`, every action is a fake request that shows a toast, and sign-in accepts any credentials. Nothing talks to `GoFlexaBackend` yet. The data shapes mirror the backend's admin resources, so wiring a page later means swapping its `src/data` import for an API call.

## Pages

Every screen is its own route (`src/App.tsx`). Detail screens open from the lists.

| Area | Routes |
| --- | --- |
| Sign-in | `/login`, `/login/two-factor`, `/forgot-password`, `/reset-password` |
| Dashboard | `/` |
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

## Mock authentication and roles

`src/auth/auth.tsx`. Sign in with any email and password, pick a **demo role**, then enter any six digits for 2FA. The session is kept in `localStorage`.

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
