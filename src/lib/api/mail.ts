import { api } from "./client"

/**
 * The emails the platform sends (admins only): /admin/mail/templates. Previews
 * and test sends use made-up sample data, never a real customer's.
 */

export interface MailTemplate {
  key: string
  name: string
  group: string
  audience: "customer" | "staff"
  /** When this email goes out. */
  description: string
}

export type MailScheme = "light" | "dark"

export interface MailPreview {
  key: string
  subject: string
  html: string
  text: string
}

export const listMailTemplates = (signal?: AbortSignal) =>
  api<MailTemplate[]>("/admin/mail/templates", { signal })

export const previewMailTemplate = (
  key: string,
  scheme: MailScheme,
  signal?: AbortSignal
) =>
  api<MailPreview>(`/admin/mail/templates/${key}`, {
    query: { scheme },
    signal,
  })

/** Sends the sample now; answers MAIL_SEND_FAILED if the mail server refuses. */
export const sendTestMail = (key: string, to: string) =>
  api<{ sent: boolean; to: string }>(`/admin/mail/templates/${key}/test`, {
    method: "POST",
    body: { to },
  })
