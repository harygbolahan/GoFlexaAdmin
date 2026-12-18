/**
 * Where a supplier's API is reached (its base URL) is for the account owner
 * to change, not for every admin: pointing it somewhere else sends the
 * supplier's API key and every order there.
 *
 * This only decides what the admin app shows. It is not a security check:
 * the backend still accepts the change from any admin until it is locked there
 * too.
 */
export const OWNER_EMAIL = "harygbolahan@gmail.com"

/** Whether the signed-in staff member is the account owner. */
export const isOwner = (user: { email?: string | null } | null | undefined) =>
  user?.email?.trim().toLowerCase() === OWNER_EMAIL

/** A supplier's base URL setting, e.g. numbers.daisysms_base_url or data.vicom_base_url. */
const SUPPLIER_URL =
  /^(numbers|data|esim|accounts|boosting)\.[a-z0-9_]+_base_url$/

export const isSupplierUrlSetting = (key: string) => SUPPLIER_URL.test(key)
