"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { RedactedCard } from "@netrunner/engine";
import { useState, type MouseEvent } from "react";
import { CardText } from "./CardText";

export type CardImageSize = "medium" | "large";

interface CardViewProps {
  card: RedactedCard;
  size?: CardImageSize;
  className?: string;
  onClick?: () => void;
  selected?: boolean;
  /** Briefly pulses the border — this card is what the just-revealed log/AI step was about. */
  highlighted?: boolean;
  /** Steady glow — there's a legal action for this card right now. Distinct from `highlighted` (transient, "something just happened to this card"). */
  legal?: boolean;
}

/**
 * Renders one card: the NetrunnerDB-hosted image when it loads, falling
 * back to a text card built from CardDef otherwise (spec §10.2: "the app
 * must be fully playable with zero images loaded"). A card whose identity
 * is hidden from the viewer (`card.code === null`, per `view()`'s
 * redaction) always renders as a plain card back — never a broken image
 * request for something the viewer isn't allowed to know about.
 */
export function CardView({ card, size = "medium", className, onClick, selected, highlighted, legal }: CardViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const isFaceDown = card.code === null;

  const widthClass = size === "large" ? "w-48" : "w-28";
  const base = `relative flex flex-shrink-0 flex-col overflow-hidden rounded-md border text-left transition-colors focus-ring card-enter ${widthClass} ${
    selected
      ? "border-accent ring-2 ring-accent"
      : highlighted
        ? "border-accent card-highlight"
        : legal
          ? "border-runner-blue/70 shadow-[0_0_6px_rgba(0,209,255,0.35)]"
          : "border-line"
  } ${onClick ? "cursor-pointer hover:border-accent/70" : ""} ${className ?? ""}`;

  // Cards render as buttons nested inside larger clickable regions now (a
  // server tile's own click starts a run) — stop the click here so
  // selecting/inspecting a specific card never also fires the container's
  // click.
  const handleClick = onClick
    ? (event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onClick();
      }
    : undefined;

  if (isFaceDown) {
    return (
      <button type="button" className={`${base} bg-panel`} onClick={handleClick} disabled={!onClick} aria-label="Face-down card">
        <div className="flex h-24 w-full items-center justify-center bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)] text-[10px] text-[#7a8296]">
          NETRUNNER
        </div>
      </button>
    );
  }

  const def = getCard(card.code as CardCode);
  const imageUrl = `https://card-images.netrunnerdb.com/v2/${size}/${def.code}.jpg`;

  return (
    <button type="button" className={`${base} bg-panel`} onClick={handleClick} disabled={!onClick} aria-label={def.title}>
      {!imageFailed ? (
        <img
          src={imageUrl}
          alt={def.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-auto w-full"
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
      )}
      {card.counters.advancement > 0 && (
        <span className="absolute right-1 top-1 rounded bg-ink/80 px-1 text-[10px] font-bold text-accent">adv {card.counters.advancement}</span>
      )}
      {card.rezzed === false && card.zone.kind.startsWith("server") && (
        <span className="absolute left-1 top-1 rounded bg-ink/80 px-1 text-[10px] text-[#9aa3b8]">unrezzed</span>
      )}
    </button>
  );
}
