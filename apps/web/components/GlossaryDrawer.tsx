"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY_GROUPS, glossaryEntryDomId, searchGlossary, type GlossaryEntry, type GlossaryId } from "../lib/glossary";
import { CardText } from "./CardText";

/**
 * The glossary (spec §10.4's rules reference): every entry in
 * `lib/glossary.ts`, grouped, with a search box. It opens from the table's
 * "?" button, or at one entry from a tip's "Learn more" (or ? on a focused
 * element with a tip), which it scrolls to, highlights and focuses; otherwise
 * focus goes to the search box. On close, focus goes back where it was as
 * soon as it starts to slide away, and the closing panel takes no input.
 * Closes on Escape, Close, or a click beside it, like History.
 *
 * `openId` changes on every opening. Reopened while still animating closed,
 * the panel isn't mounted again, so it's what moves focus in a second time.
 */
export function GlossaryDrawer({
  open,
  entryId,
  openId,
  onClose,
}: {
  open: boolean;
  entryId: GlossaryId | null;
  openId: number;
  onClose: () => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-[72] bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
            onClick={onClose}
          />
          <motion.div
            key="panel"
            className="fixed inset-y-0 right-0 z-[73] flex w-[min(400px,100vw)] flex-col border-l border-line bg-panel shadow-lg"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: reduceMotion ? 0 : 0.25, ease: "easeOut" }}
          >
            <GlossaryPanel entryId={entryId} openId={openId} onClose={onClose} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function GlossaryPanel({ entryId, openId, onClose }: { entryId: GlossaryId | null; openId: number; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const titleId = useId();
  // False from the moment it's closed, while it animates away.
  const isPresent = useIsPresent();

  // Caught on the way down and stopped: the drawer covers the table, so Escape closes it and not something underneath.
  useEffect(() => {
    if (!isPresent) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, isPresent]);

  // Focus moves in on every opening, remembering where it came from if that was outside the drawer.
  useEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && !panelRef.current?.contains(active)) returnTo.current = active;
    const entry = entryId ? document.getElementById(glossaryEntryDomId(entryId)) : null;
    if (entry) {
      entry.scrollIntoView({ block: "center" });
      entry.focus({ preventScroll: true });
    } else {
      searchRef.current?.focus();
    }
  }, [entryId, openId]);

  // Once closed, focus goes back right away, not after the exit animation, if that's still on screen (not a tip that has closed since).
  useEffect(() => {
    if (isPresent) return;
    const el = returnTo.current;
    if (el?.isConnected && el.getClientRects().length > 0) el.focus();
  }, [isPresent]);

  const results = searchGlossary(query);
  const searching = query.trim() !== "";

  return (
    <div ref={panelRef} role="dialog" inert={!isPresent} aria-labelledby={titleId} className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex flex-shrink-0 items-center justify-between">
        <h2 id={titleId} className="text-xs font-semibold uppercase tracking-wide text-[#9aa3b8]">
          Glossary
        </h2>
        <button type="button" className="focus-ring text-xs text-[#9aa3b8] hover:text-accent" onClick={onClose}>
          Close
        </button>
      </div>
      <input
        ref={searchRef}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search terms"
        aria-label="Search the glossary"
        className="focus-ring flex-shrink-0 rounded border border-line bg-ink px-2 py-1.5 text-sm text-[#e7e9ee] placeholder:text-[#6b7385]"
      />
      <div data-testid="glossary-list" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        {results.length === 0 && <p className="px-2.5 py-2 text-xs text-[#9aa3b8]">Nothing matches “{query.trim()}”.</p>}
        {searching ? (
          <div className="flex flex-col gap-1">
            {results.map((entry) => (
              <Entry key={entry.id} entry={entry} highlighted={false} showGroup />
            ))}
          </div>
        ) : (
          GLOSSARY_GROUPS.map((group) => (
            <section key={group} className="mb-3" aria-label={group}>
              <h3 className="sticky top-0 z-[1] bg-panel px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent">{group}</h3>
              <div className="flex flex-col gap-1">
                {results
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <Entry key={entry.id} entry={entry} highlighted={entry.id === entryId} showGroup={false} />
                  ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function Entry({ entry, highlighted, showGroup }: { entry: GlossaryEntry; highlighted: boolean; showGroup: boolean }) {
  const nameId = useId();
  return (
    <article
      id={glossaryEntryDomId(entry.id as GlossaryId)}
      tabIndex={-1}
      aria-labelledby={nameId}
      className={`focus-ring scroll-mt-8 rounded-md border px-2.5 py-2 ${highlighted ? "border-accent bg-accent/10" : "border-transparent"}`}
    >
      <div className="flex items-baseline gap-1.5">
        <h4 id={nameId} className="text-sm font-semibold text-[#e7e9ee]">
          {entry.name}
        </h4>
        {entry.symbol && <CardText text={entry.symbol} className="text-xs" />}
        {showGroup && <span className="ml-auto text-[10px] uppercase tracking-wider text-[#6b7385]">{entry.group}</span>}
      </div>
      <CardText text={entry.text} className="mt-0.5 text-xs leading-relaxed text-[#c3c9d6]" />
    </article>
  );
}
