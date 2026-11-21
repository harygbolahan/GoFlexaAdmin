# GoFlexa Admin

Admin console for the GoFlexa marketplace. React 19, TypeScript, Vite, Tailwind v4 and Base UI.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
npm run lint
```

## Branding (shared with the user app)

- **Fonts:** Satoshi for text and Clash Display for headings, loaded from `public/fonts` in `src/index.css`.
- **Colours:** the brand orange `#FE6303`, peach `#FFB288` and the charcoal scale are CSS variables in `src/index.css` (light and dark). Change them there; every component reads the tokens.
- **Logo:** `public/brand`. Use `<BrandLogo />` (follows the theme) or `<BrandLogo variant="dark" />` on fixed dark backgrounds.
- **Dark mode:** `class="dark"` on `<html>`, managed by `ThemeProvider`. Press `d` to toggle.

## Sample page

`src/App.tsx` is a single page with five sections (all using sample data from `src/data/mock.ts`):

| Section | What it shows |
| --- | --- |
| Overview | Stat cards, interactive revenue chart, revenue by service, activity feed |
| Orders | Search, filters, sorting, pagination, bulk select, row menu, detail slide-over, refund with undo, CSV export |
| Users | Fund-wallet form modal, suspend / reactivate, type-to-confirm delete |
| Pricing & settings | Validated form, unsaved-changes tracking, per-service markups, live brand colour |
| Notifications & dialogs | Every toast variant and modal type in one place |

## Custom toast and modals

- **Toasts** (`src/components/ui/toast.tsx`): `const toast = useToast()` then `toast.success(...)`, `.error`, `.warning`, `.info`, `.loading`, `.update(id, ...)`, `.promise(...)`, `.show({ action, duration })`, `.dismiss()`. They pause on hover and respect reduced motion.
- **Modals** (`src/components/ui/modal.tsx`): `<Modal>` for centred dialogs (`size`) and slide-over panels (`side="right"`); `const confirm = useConfirm()` for promise-based confirms with `tone`, `requireText` (type to confirm) and an async `onConfirm`.

The providers are mounted in `src/main.tsx`.
