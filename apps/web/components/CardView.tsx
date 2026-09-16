"use client";

import { getCard, type CardCode } from "@netrunner/data";
import type { Counters, InstanceId, RedactedCard } from "@netrunner/engine";
import { useState, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import { serverLabel } from "../lib/labels";
import { useGameStore } from "../lib/store";
import { cardTokens, type TokenKind } from "../lib/tokens";
import { CardText } from "./CardText";

/**
 * Where a card is drawn, which decides how wide it renders. Widths come from CSS variables
 * the table sets (see `tableCssVars` in lib/tableLayout.ts, and `--card-w`
 * set per battlefield half by `ServerRow`/`RigArea`), so each zone can
 * shrink its own cards to fit instead of scrolling:
 * - board: installed cards and piles, `--card-w`
 * - hand: the human's own fanned hand, `--hand-card-w`
 * - stage: a card shown large mid-table (an accessed card, the AI's reveal), `--stage-card-w` from `tableMetrics`; `RunTunnel` sets its own for its gates
 * - menu: the selected card in `ActionMenu`, as wide as the menu at most and capped by the height the menu has left for it
 * - zoom: the hover preview, `--zoom-w`
 * - large: fixed-width overlays (access)
 */
export type CardSize = "board" | "hand" | "stage" | "menu" | "zoom" | "large";

const SIZES: Record<CardSize, { width: string; fixedAspect: boolean }> = {
  // All draw the large image: a board card on a sparse table is wider than the medium one, and twice that on a 2x screen.
  board: { width: "w-[var(--card-w,7rem)]", fixedAspect: true },
  hand: { width: "w-[var(--hand-card-w,12rem)]", fixedAspect: true },
  stage: { width: "w-[var(--stage-card-w,12rem)]", fixedAspect: true },
  menu: { width: "w-[min(100cqw,calc(100cqh/1.4))]", fixedAspect: true },
  zoom: { width: "w-[var(--zoom-w,18rem)]", fixedAspect: false },
  large: { width: "w-48", fixedAspect: false },
};

/** A card's NetrunnerDB image. Every size draws the large one, so a card preloaded here is instant anywhere. */
export function cardImageUrl(code: CardCode): string {
  return `https://card-images.netrunnerdb.com/v2/large/${code}.jpg`;
}

interface CardViewProps {
  card: RedactedCard;
  size?: CardSize;
  /** Lie the card sideways, as installed ice does on a physical table. Takes card-height × card-width of space. */
  rotated?: boolean;
  /** Whether hovering/focusing this card shows it in `HoverZoom`. Off for cards that are already shown large. */
  zoomable?: boolean;
  className?: string;
  /** Makes the card a button. Without it the card is an image, and not a tab stop. */
  onClick?: (() => void) | undefined;
  selected?: boolean;
  /** Briefly pulses the border — this card is what the just-revealed log/AI step was about. */
  highlighted?: boolean;
  /** Steady glow — there's a legal action for this card right now. Distinct from `highlighted` (transient, "something just happened to this card"). */
  legal?: boolean;
  /** A short note across the bottom of the card, e.g. what's hosted on it ("+ Botulus") or what it's hosted on ("on Diviner"). Also read out as part of its name. */
  badge?: string | null;
  /** Replaces the card's own accessible name, for a card that stands for something else: a pile's top card, which opens the pile, or a prompt option ("Choose Hedge Fund (in Archives)"). */
  ariaLabel?: string | undefined;
  /** An installed icebreaker's strength right now, drawn on the card and read out with its name. Highlighted when it isn't the printed strength. */
  strength?: number | null;
  /** Whether to tag an unrezzed installed card "unrezzed". Off where the card is shown for another reason, like the result of accessing it. */
  showRezState?: boolean;
}

/** What a card hidden from the viewer is called: where it is is all there is to say. */
function hiddenCardTitle(card: RedactedCard): string {
  const zone = card.zone;
  if (zone.kind === "server-ice") return `Unrezzed ice on ${serverLabel(zone.serverId)}`;
  if (zone.kind === "server-root") return `Face-down card in ${serverLabel(zone.serverId)}`;
  return "Face-down card";
}

/** Glyph and colors per token kind. The glyph means a token is never told apart by color alone. `︎` keeps ☣ and ⚡ as text rather than color emoji. */
const TOKEN_STYLE: Record<TokenKind, { glyph: string; className: string }> = {
  advancement: { glyph: "◆", className: "bg-gradient-to-b from-[#f2c14e] to-[#b07d12] text-ink ring-[#fff3c4]/70" },
  agenda: { glyph: "★", className: "bg-gradient-to-b from-[#6b8cff] to-[#2f4db8] text-white ring-white/60" },
  power: { glyph: "⚡︎", className: "bg-gradient-to-b from-[#b69cff] to-[#6b46d6] text-white ring-white/60" },
  virus: { glyph: "☣︎", className: "bg-gradient-to-b from-[#5ee08a] to-[#17803d] text-ink ring-[#d9ffe6]/70" },
  credit: { glyph: "¢", className: "bg-gradient-to-b from-[#ffe27a] to-[#c99a06] text-ink ring-[#fff6cc]/70" },
};

/**
 * Tokens on a card, drawn the way they'd sit on a physical card: a row of
 * pills across the art, sized from the card's own width (each card is a size
 * container) so they stay readable from the smallest board card to the zoom
 * preview. Tokens are public, so they show on face-down cards too; an
 * advanced card in a remote is exactly what the Runner needs to see.
 */
function CardTokens({ counters }: { counters: Counters }) {
  const tokens = cardTokens(counters);
  if (tokens.length === 0) return null;
  return (
    <span className="pointer-events-none absolute inset-x-0 top-[38%] z-10 flex flex-wrap justify-center gap-[3cqw] px-[4cqw]" aria-hidden>
      {tokens.map((token) => (
        <span
          key={`${token.kind}-${token.count}`}
          title={token.label}
          className={`token-pop flex items-center gap-[1.5cqw] rounded-full px-[5cqw] py-[1.5cqw] text-[clamp(9px,13cqw,20px)] font-black leading-none shadow-[0_2px_6px_rgba(0,0,0,0.7)] ring-1 ${TOKEN_STYLE[token.kind].className}`}
        >
          <span className="text-[0.8em]">{TOKEN_STYLE[token.kind].glyph}</span>
          {token.count}
        </span>
      ))}
    </span>
  );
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
 * A card with `onClick` is a `<button>`, and a tab stop whose focus opens
 * `HoverZoom` like hovering does. Any other card is an image
 * (`role="img"`), not focusable: a button that does nothing is noise to a
 * keyboard or screen-reader player. Hovering a face-up one still zooms it.
 * The clickable button carries `data-card-id`, so `ActionMenu` can hand focus
 * back to the card that opened it.
 */
export function CardView({
  card,
  size = "board",
  rotated = false,
  zoomable = true,
  className,
  onClick,
  selected,
  highlighted,
  legal,
  badge,
  ariaLabel,
  strength = null,
  showRezState = true,
}: CardViewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const isFaceDown = card.code === null;
  const sizing = SIZES[size];
  const aspect = sizing.fixedAspect || isFaceDown ? "aspect-[300/419]" : "";
  // Lets `TargetReticle` find a card's spot on the table. Only board cards: the same card can also be drawn large in an overlay.
  const tableCardId = size === "board" ? card.id : undefined;

  const base = `relative flex flex-shrink-0 flex-col overflow-hidden rounded-md border text-left transition-colors focus-ring card-enter [container-type:inline-size] ${sizing.width} ${aspect} ${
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
          onFocus: (event: FocusEvent<HTMLElement>) => useGameStore.getState().setHoveredCard(card.id, event.currentTarget.matches(":focus-visible")),
          onBlur: () => clearHover(card.id),
        }
      : {};

  let face: ReactNode;
  let title: string;
  if (isFaceDown) {
    title = hiddenCardTitle(card);
    face = (
      <div className="flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(45deg,#1a2030,#1a2030_6px,#141924_6px,#141924_12px)] text-[8px] tracking-widest text-[#7a8296]">
        NETRUNNER
      </div>
    );
  } else {
    const def = getCard(card.code as CardCode);
    title = def.title;
    face = !imageFailed ? (
      <img
        src={cardImageUrl(def.code)}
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
  // Strength and tokens are part of what the card is right now, so they're in its name ("Echelon, strength 4", "Nico Campaign, 6 credits").
  const label = ariaLabel ?? [title, ...(strength !== null ? [`strength ${strength}`] : []), ...cardTokens(card.counters).map((t) => t.label), ...(badge ? [badge] : [])].join(", ");
  const printed = card.code ? getCard(card.code as CardCode) : null;
  const strengthChanged = strength !== null && printed !== null && "strength" in printed && strength !== (printed.strength ?? 0);

  // On a sideways card these sit on the unrotated wrapper so they stay readable.
  const badges = (
    <>
      <CardTokens counters={card.counters} />
      {showRezState && !isFaceDown && card.rezzed === false && card.zone.kind.startsWith("server") && (
        <span className="pointer-events-none absolute left-1 top-1 z-10 rounded bg-ink/85 px-1 text-[9px] leading-tight text-[#9aa3b8]">unrezzed</span>
      )}
      {strength !== null && (
        <span
          className={`pointer-events-none absolute left-1 top-1 z-10 rounded bg-ink/90 px-1 text-[clamp(9px,11cqw,14px)] font-bold leading-tight ${strengthChanged ? "text-accent" : "text-[#e7e9ee]"}`}
          aria-hidden
        >
          Str {strength}
        </span>
      )}
      {badge && (
        <span
          className="pointer-events-none absolute inset-x-1 bottom-1 z-10 truncate rounded bg-ink/90 px-1 text-center text-[9px] font-semibold leading-tight text-accent"
          aria-hidden
        >
          {badge}
        </span>
      )}
    </>
  );

  const button = onClick ? (
    <button
      type="button"
      className={`${base} bg-panel`}
      onClick={handleClick}
      aria-label={label}
      data-card-id={card.id}
      data-table-card-id={rotated ? undefined : tableCardId}
      {...hoverHandlers}
    >
      {face}
      {!rotated && badges}
    </button>
  ) : (
    <div role="img" className={`${base} bg-panel`} aria-label={label} data-table-card-id={rotated ? undefined : tableCardId} {...hoverHandlers}>
      {face}
      {!rotated && badges}
    </div>
  );

  if (!rotated) return button;
  return (
    <div
      data-table-card-id={tableCardId}
      className={`relative flex-shrink-0 [container-type:inline-size] ${className ?? ""}`}
      style={{ width: "calc(var(--card-w, 7rem) * 1.3967)", height: "var(--card-w, 7rem)" }}
    >
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90">{button}</div>
      {badges}
    </div>
  );
}
