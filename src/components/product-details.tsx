import { parseProductDetails, splitLinks, type DetailBlock } from "@/lib/productDetails"

function Line({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((p, i) =>
        p.href ? (
          <a
            key={i}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium break-all text-primary underline underline-offset-2"
          >
            {p.text}
          </a>
        ) : (
          p.text
        )
      )}
    </>
  )
}

function Block({ block, inStep }: { block: DetailBlock; inStep: boolean }) {
  const indent = inStep ? "pl-9" : ""
  switch (block.type) {
    case "tags":
      return (
        <ul className="flex flex-wrap gap-1.5">
          {block.items.map((item, i) => (
            <li
              key={i}
              className="rounded-full border bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
            >
              {item}
            </li>
          ))}
        </ul>
      )
    case "heading":
      return (
        <h5 className="mt-3 border-t pt-4 text-sm font-bold text-foreground first:mt-0 first:border-0 first:pt-0">
          <Line text={block.text} />
        </h5>
      )
    case "step":
      return (
        <h6 className="mt-1 flex items-start gap-3 text-sm font-semibold text-foreground">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {block.number}
          </span>
          <span className="min-w-0 pt-0.5 font-bold">
            {block.text ? <Line text={block.text} /> : `Step ${block.number}`}
          </span>
        </h6>
      )
    case "list": {
      const List = block.ordered ? "ol" : "ul"
      return (
        <div className={indent}>
          <List
            className={`flex flex-col gap-1.5 pl-5 marker:text-primary ${block.ordered ? "list-decimal" : "list-disc"}`}
          >
            {block.items.map((item, i) => (
              <li key={i}>
                <Line text={item} />
              </li>
            ))}
          </List>
        </div>
      )
    }
    case "format":
      return (
        <div className={indent}>
          <p className="rounded-lg border bg-muted px-3 py-2 font-mono text-xs text-foreground">
            {block.text}
          </p>
        </div>
      )
    case "or":
      return (
        <p className="flex items-center gap-3 text-[11px] font-bold text-muted-foreground uppercase before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
          or
        </p>
      )
    case "text":
      return (
        <p className={indent}>
          {block.label && (
            <span className="font-semibold text-foreground">{block.label}: </span>
          )}
          <Line text={block.text} />
        </p>
      )
  }
}

/**
 * The supplier's text for an accounts listing, laid out as the customer sees
 * it: what the accounts are, how their data is arranged and the steps to log
 * in. Staff read it next to the delivered logins when answering a claim.
 */
export function ProductDetails({ text }: { text: string }) {
  const blocks = parseProductDetails(text)
  // What follows a step is indented under it, until the next section.
  const underStep: boolean[] = []
  blocks.reduce((inStep, b, i) => {
    underStep[i] = inStep
    return b.type === "step" || (inStep && b.type !== "heading")
  }, false)

  return (
    <div className="flex flex-col gap-2.5 text-sm leading-relaxed break-words text-muted-foreground">
      {blocks.map((b, i) => (
        <Block key={i} block={b} inStep={underStep[i]} />
      ))}
    </div>
  )
}
