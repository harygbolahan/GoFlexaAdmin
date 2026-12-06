/**
 * Reads the plain-text description of an accounts listing (one line per
 * paragraph, "• " for list items) into blocks that can be laid out. Anything
 * it doesn't recognise stays an ordinary paragraph, so no text is ever lost.
 */

export type DetailBlock =
  /** The opening "A | B | C" summary line. */
  | { type: "tags"; items: string[] }
  | { type: "heading"; text: string }
  | { type: "step"; number: string; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  /** How the account data is laid out, e.g. "login : password : 2FA code". */
  | { type: "format"; text: string }
  /** A lone "OR" between two choices. */
  | { type: "or" }
  | { type: "text"; label?: string; text: string }

const BULLET = /^(?:[•●▪◦‣∙✓✔✅☑]️?\s*|[-–*]\s+)(.+)$/u
const NUMBERED = /^\d{1,2}[.)]\s+(.+)$/
const STEP = /^step\s*(\d{1,2})(?:\s*[:.)\-–—]\s*|\s+|$)(.*)$/i
const OR = /^[-–—=(\s]*or[-–—=):\s]*$/i
const URL_LIKE = /https?:\/\/|www\./i
const DATA_WORD = /\b(?:log ?in|e-?mail|mail|pass(?:word)?|user(?:name)?|2fa|cookies?|token|phone|recovery|uid|id|key|secret|backup)\b/i
const HEADING_WORD =
  /^[^\p{L}\p{N}]*(?:accounts? format|format|how to|important|notes?|warning|attention|features?|requirements?|description|instructions?|recommendations?|warranty|what you get)\b/iu

function isFormat(line: string): boolean {
  if (line.length > 160 || URL_LIKE.test(line) || /[.!?]$/.test(line)) return false
  const parts = line.split(/\s*(?:----|[:|;])\s*/).filter(Boolean)
  if (parts.length < 2 || parts.some((p) => p.length > 30 || p.split(/\s+/).length > 3)) return false
  return parts.filter((p) => DATA_WORD.test(p.replace(/_/g, " "))).length >= 2
}

/** Short, unpunctuated and not "Label: value" — what a section title looks like. */
function looksLikeTitle(line: string): boolean {
  return (
    line.length <= 70 &&
    !/[.!?,;…]$/.test(line) &&
    !/:\s+\S/.test(line) &&
    /\p{L}/u.test(line) &&
    !URL_LIKE.test(line) &&
    !BULLET.test(line) &&
    !NUMBERED.test(line) &&
    !STEP.test(line) &&
    !OR.test(line) &&
    !isFormat(line)
  )
}

export function parseProductDetails(text: string): DetailBlock[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const blocks: DetailBlock[] = []

  const addItem = (ordered: boolean, item: string) => {
    const last = blocks[blocks.length - 1]
    if (last?.type === "list" && last.ordered === ordered) last.items.push(item)
    else blocks.push({ type: "list", ordered, items: [item] })
  }

  lines.forEach((line, i) => {
    if (i === 0) {
      const tags = line.split(/\s+\|\s+/)
      if (tags.length >= 3 && tags.every((t) => t.length <= 60) && !isFormat(line)) {
        blocks.push({ type: "tags", items: tags })
        return
      }
    }

    const step = STEP.exec(line)
    if (step) return void blocks.push({ type: "step", number: step[1], text: step[2].trim() })

    const bullet = BULLET.exec(line)
    if (bullet) return addItem(false, bullet[1])

    const numbered = NUMBERED.exec(line)
    if (numbered) return addItem(true, numbered[1])

    if (OR.test(line)) return void blocks.push({ type: "or" })
    if (isFormat(line)) return void blocks.push({ type: "format", text: line })

    if (looksLikeTitle(line)) {
      // A run of short lines is a plain list somebody typed without bullets, not a stack of titles.
      const alone =
        i + 1 < lines.length && !looksLikeTitle(lines[i + 1]) && !(i > 0 && blocks[blocks.length - 1]?.type === "text" && looksLikeTitle(lines[i - 1]))
      if (line.endsWith(":") || HEADING_WORD.test(line) || alone) {
        return void blocks.push({ type: "heading", text: line.replace(/\s*:$/, "") })
      }
    }

    const labelled = /^([^:()]{2,30}):\s+(.+)$/.exec(line)
    if (labelled && !URL_LIKE.test(labelled[1])) {
      return void blocks.push({ type: "text", label: labelled[1], text: labelled[2] })
    }
    blocks.push({ type: "text", text: line })
  })

  return blocks
}

/** Chat links lead to a person, not to instructions, so they stay plain text. */
const CHAT_LINK = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|discord\.gg)(?:[/?#]|$)/i

export type TextPart = { text: string; href?: string }

/** Splits a line into plain text and web addresses that can be opened. */
export function splitLinks(line: string): TextPart[] {
  const parts: TextPart[] = []
  let done = 0
  for (const match of line.matchAll(/(?:https?:\/\/|www\.)[^\s<>"']+/gi)) {
    let url = match[0]
    // Punctuation and closing brackets around an address belong to the sentence.
    for (;;) {
      const end = url.slice(-1)
      const unopened = (end === ")" && !url.includes("(")) || (end === "]" && !url.includes("["))
      if (!unopened && !".,;:!?".includes(end)) break
      url = url.slice(0, -1)
    }
    if (CHAT_LINK.test(url) || !/[^/.]\.[^/.]/.test(url)) continue
    if (match.index > done) parts.push({ text: line.slice(done, match.index) })
    parts.push({ text: url, href: /^www\./i.test(url) ? `https://${url}` : url })
    done = match.index + url.length
  }
  if (done < line.length) parts.push({ text: line.slice(done) })
  return parts
}
