"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { CardKey } from "../lib/cardKey";
import { CardText } from "./CardText";

/**
 * The key beside a card shown large (`HoverZoom`): what each printed stat
 * means, then its type, subtypes and keywords, explained. Like the zoom it's
 * only to read, so it takes no pointer events; ? opens the glossary at the
 * card's type. Each name runs straight into its explanation, to stay short
 * enough to fit beside the card. `stacked` puts it under the card instead,
 * on a phone, where it gets the height the card leaves, and drops the
 * glossary key hint, since a phone has no keyboard to press it on.
 */
export function CardKeyPanel({ cardKey, stacked = false }: { cardKey: CardKey; stacked?: boolean }) {
  // Under the card on a phone a wordy key can run out of room, and nothing
  // here scrolls (it takes no touches), so its end fades out rather than
  // stopping mid-sentence at a hard edge.
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    setOverflows(stacked && el !== null && el.scrollHeight > el.clientHeight + 1);
  }, [cardKey, stacked]);
  return (
    <div
      ref={ref}
      className={`flex w-72 flex-col ${overflows ? "[mask-image:linear-gradient(to_bottom,black_80%,transparent)]" : ""} ${
        stacked
          ? "max-h-[calc(100dvh-var(--zoom-w,18rem)*1.4-2.5rem)] max-w-[calc(100vw-1.5rem)]"
          : "max-h-[calc(100dvh-1.5rem)] max-w-[calc(100vw-var(--zoom-w,18rem)-2.5rem)]"
      } gap-2 overflow-hidden rounded-lg border border-line bg-panel/95 p-2.5 text-[11px] leading-snug text-fg-soft shadow-[0_12px_40px_rgba(0,0,0,0.75)]`}
    >
      {cardKey.rows.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {cardKey.rows.map((row) => (
            <li key={row.label} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2">
              <span className="flex items-baseline justify-end gap-0.5 text-sm font-bold leading-tight tabular-nums text-accent">
                {row.value}
                {row.symbol && <CardText text={row.symbol} className="text-[10px]" inline />}
              </span>
              <span>
                <span className="font-semibold text-fg">{row.label}.</span> <CardText text={row.text} inline />
              </span>
            </li>
          ))}
        </ul>
      )}
      <ul className={`flex flex-col gap-1.5 ${cardKey.rows.length > 0 ? "border-t border-line pt-2" : ""}`}>
        {cardKey.chips.map((chip) => (
          <li key={chip.name}>
            <span className="mr-1 inline-block rounded border border-accent/50 px-1.5 font-semibold leading-tight text-accent">{chip.name}</span>
            <CardText text={chip.text} inline />
          </li>
        ))}
      </ul>
      {!stacked && <p className="text-[10px] text-fg-dim">Press ? for the glossary</p>}
    </div>
  );
}
