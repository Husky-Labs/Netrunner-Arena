"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { InstanceId, RedactedCard } from "@netrunner/engine";
import { useState, type MouseEvent, type ReactNode } from "react";
import { useGameStore } from "../lib/store";
import { CardText } from "./CardText";

/**
 * Where a card is drawn, which decides both how wide it renders and which
 * NetrunnerDB image resolution it fetches. Widths come from CSS variables
 * the table sets (see `tableCssVars` in lib/tableLayout.ts, and `--card-w`
 * set per battlefield half by `ServerRow`/`RigArea`), so each zone can
 * shrink its own cards to fit instead of scrolling:
 * - board: installed cards and piles, `--card-w`
 * - hand: the human's own fanned hand, `--hand-card-w`
 * - stage: the current ice during a run, `--stage-card-w`, also capped by the height of the half it sits in
 * - zoom: the hover preview, `--zoom-w`
 * - large: fixed-width overlays (card menu, access)
 */
export type CardSize = "board" | "hand" | "stage" | "zoom" | "large";

const SIZES: Record<CardSize, { image: "medium" | "large"; width: string; fixedAspect: boolean }> = {
  board: { image: "medium", width: "w-[var(--card-w,7rem)]", fixedAspect: true },
  hand: { image: "large", width: "w-[var(--hand-card-w,12rem)]", fixedAspect: true },
  stage: { image: "large", width: "w-[min(var(--stage-card-w,12rem),calc((100cqh_-_4rem)/1.4))]", fixedAspect: true },
  zoom: { image: "large", width: "w-[var(--zoom-w,18rem)]", fixedAspect: false },
  large: { image: "large", width: "w-48", fixedAspect: false },
};

interface CardViewProps {
  card: RedactedCard;
  size?: CardSize;
  /** Lie the card sideways, as installed ice does on a physical table. Takes card-height × card-width of space. */
  rotated?: boolean;
  /** Whether hovering/focusing this card shows it in `HoverZoom`. Off for cards that are already shown large. */
  zoomable?: boolean;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
  /** Briefly pulses the border — this card is what the just-revealed log/AI step was about. */
  highlighted?: boolean;
  /** Steady glow — there's a legal action for this card right now. Distinct from `highlighted` (transient, "something just happened to this card"). */
  legal?: boolean;
}

function clearHover(id: InstanceId) {
  const store = useGameStore.getState();
  if (store.hoveredCardId === id) store.setHoveredCard(null);
}

/**
 * Renders one card: the NetrunnerDB-hosted image when it loads, falling
 * back to a text card built from CardDef otherwise (spec §10.2: "the app
 * must be fully playable with zero images loaded"). A card whose identity
 * is hidden from the viewer (`card.code === null`, per `view()`'s
 * redaction) always renders as a plain card back — never a broken image
 * request for something the viewer isn't allowed to know about.
 *
 * Always a `<button>`, even when there's nothing to click: non-clickable
 * cards use `aria-disabled` rather than `disabled`, because browsers don't
 * reliably deliver mouse events to disabled buttons, and hover is how every
 * face-up card opens `HoverZoom`.
 */
export function CardView({ card, size = "board", rotated = false, zoomable = true, className, onClick, selected, highlighted, legal }: CardViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const isFaceDown = card.code === null;
  const sizing = SIZES[size];
  const aspect = sizing.fixedAspect || isFaceDown ? "aspect-[300/419]" : "";

  const base = `relative flex flex-shrink-0 flex-col overflow-hidden rounded-md border text-left transition-colors focus-ring card-enter ${sizing.width} ${aspect} ${
    selected
      ? "border-accent ring-2 ring-accent"
      : highlighted
        ? "border-accent card-highlight"
        : legal
          ? "border-runner-blue/70 shadow-[0_0_6px_rgba(0,209,255,0.35)]"
          : "border-line"
  } ${onClick ? "cursor-pointer hover:border-accent/70" : "cursor-default"} ${rotated ? "" : (className ?? "")}`;

  // Cards sit inside larger interactive regions (a server column, a pile) —
  // stop the click here so selecting a card never also fires the container's.
  const handleClick = onClick
    ? (event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onClick();
      }
    : undefined;

  const hoverHandlers =
    zoomable && !isFaceDown
      ? {
          onMouseEnter: () => useGameStore.getState().setHoveredCard(card.id),
          onMouseLeave: () => clearHover(card.id),
          onFocus: () => useGameStore.getState().setHoveredCard(card.id),
          onBlur: () => clearHover(card.id),
        }
      : {};

  let face: ReactNode;
  let label: string;
  if (isFaceDown) {
    label = "Face-down card";
    face = (
      <div className="flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)] text-[8px] tracking-widest text-[#7a8296]">
        NETRUNNER
      </div>
    );
  } else {
    const def = getCard(card.code as CardCode);
    label = def.title;
    face = !imageFailed ? (
      <img
        src={`https://card-images.netrunnerdb.com/v2/${sizing.image}/${def.code}.jpg`}
        alt={def.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className={sizing.fixedAspect ? "h-full w-full object-cover" : "h-auto w-full"}
      />
    ) : (
      <div className="flex w-full flex-col gap-1 p-2 text-xs">
        <div className="flex items-center justify-between font-semibold">
          <span>{def.title}</span>
          {"cost" in def && def.cost !== null ? <span className="text-accent">{def.cost}c</span> : null}
        </div>
        <div className="text-[10px] uppercase tracking-wide text-[#9aa3b8]">
          {def.typeCode}
          {def.subtypes.length > 0 ? ` — ${def.subtypes.join(", ")}` : ""}
        </div>
        <div className="flex gap-2 text-[10px] text-[#9aa3b8]">
          {"strength" in def && def.strength !== null ? <span>Str {def.strength}</span> : null}
          {"memoryCost" in def && def.memoryCost !== null ? <span>MU {def.memoryCost}</span> : null}
          {"trashCost" in def && def.trashCost !== null ? <span>Trash {def.trashCost}</span> : null}
          {"advancementCost" in def ? <span>Adv {def.advancementCost}</span> : null}
          {"agendaPoints" in def ? <span>{def.agendaPoints} AP</span> : null}
        </div>
        <CardText text={def.text} className="text-[10px] leading-snug text-[#c3c9d6]" />
      </div>
    );
  }

  // On a sideways card these sit on the unrotated wrapper so they stay readable.
  const badges = !isFaceDown && (
    <>
      {card.counters.advancement > 0 && (
        <span className="pointer-events-none absolute right-1 top-1 z-10 rounded bg-ink/85 px-1 text-[10px] font-bold leading-tight text-accent">
          adv {card.counters.advancement}
        </span>
      )}
      {card.rezzed === false && card.zone.kind.startsWith("server") && (
        <span className="pointer-events-none absolute left-1 top-1 z-10 rounded bg-ink/85 px-1 text-[9px] leading-tight text-[#9aa3b8]">unrezzed</span>
      )}
    </>
  );

  const button = (
    <button
      type="button"
      className={`${base} bg-panel`}
      onClick={handleClick}
      aria-disabled={onClick ? undefined : true}
      tabIndex={onClick ? undefined : -1}
      aria-label={label}
      {...hoverHandlers}
    >
      {face}
      {!rotated && badges}
    </button>
  );

  if (!rotated) return button;
  return (
    <div
      className={`relative flex-shrink-0 ${className ?? ""}`}
      style={{ width: "calc(var(--card-w, 7rem) * 1.3967)", height: "var(--card-w, 7rem)" }}
    >
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90">{button}</div>
      {badges}
    </div>
  );
}
