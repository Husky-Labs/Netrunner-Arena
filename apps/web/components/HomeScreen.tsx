"use client";

import type { Difficulty } from "@netrunner/ai";
import { deckForIdentity, deckSize, getCard, type CardCode } from "@netrunner/data";
import type { Side } from "@netrunner/engine";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { identityRoster, type IdentityChoice } from "../lib/deck";
import { FACTION_STYLE } from "../lib/factions";
import { useHelpStore } from "../lib/helpStore";
import { jackInHandoffMs, prefersReducedMotion } from "../lib/jackIn";
import { invalidSeedLabel } from "../lib/labels";
import { loadGameSetup } from "../lib/savedGame";
import { MAX_SEED, parseSeed } from "../lib/seed";
import { useGameStore } from "../lib/store";
import { cardImageUrl } from "./CardView";
import { CardText } from "./CardText";
import { HowToPlay } from "./HowToPlay";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Zahya Sadeghi: Versatile Smuggler" → name and subtitle, shown on separate lines. */
function splitTitle(title: string): { name: string; subtitle: string } {
  const at = title.indexOf(":");
  if (at === -1) return { name: title, subtitle: "" };
  return { name: title.slice(0, at), subtitle: title.slice(at + 1).trim() };
}

/**
 * A card's art. NetrunnerDB's images are the whole card, so the roster's
 * square portraits crop to the top of the frame, where the artwork is. Falls
 * back to the title on a card whose image doesn't load — the screen has to
 * work with no images at all (spec §10).
 */
function CardArt({ code, title, className, portrait = false }: { code: CardCode; title: string; className?: string; portrait?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [code]);
  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-panel p-2 text-center text-[11px] font-semibold leading-tight text-fg-muted ${className ?? ""}`}>
        {title}
      </div>
    );
  }
  return (
    <img
      src={cardImageUrl(code)}
      alt=""
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${portrait ? "object-[center_16%]" : ""} ${className ?? ""}`}
    />
  );
}

/**
 * One side's roster of identities. A radiogroup with roving tabindex: Tab
 * reaches the strip once and the arrow keys move within it, which is both the
 * ARIA pattern for "pick one of these" and the arrow-key selection a
 * character-select screen is expected to have.
 */
function Roster({ side, value, onChange }: { side: Side; value: CardCode; onChange: (code: CardCode) => void }) {
  const codes = identityRoster(side);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, codes.indexOf(value));

  function move(delta: number) {
    const nextIndex = (index + delta + codes.length) % codes.length;
    const next = codes[nextIndex];
    if (!next) return;
    onChange(next);
    refs.current[nextIndex]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={`${titleCase(side)} identity`}
      className={`flex gap-2.5 px-[clamp(26px,3.4vw,60px)] ${side === "corp" ? "justify-end" : ""}`}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {codes.map((code, i) => {
        const def = getCard(code);
        const selected = code === value;
        return (
          <button
            key={code}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            aria-label={def.title}
            onClick={() => onChange(code)}
            className={`home-cut focus-ring relative aspect-square w-[clamp(58px,6.2vw,86px)] flex-none overflow-hidden border bg-panel transition-[filter,transform] duration-150 ${
              selected ? "border-[var(--tint)] shadow-[0_0_0_1px_var(--tint),0_0_22px_color-mix(in_srgb,var(--tint)_45%,transparent)]" : "border-line"
            } ${selected ? "" : "brightness-[.62] saturate-[.35] hover:-translate-y-0.5 hover:brightness-100 hover:saturate-100"}`}
          >
            <CardArt code={code} title={def.title} portrait />
            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/95 from-55% to-transparent px-1 py-1 text-[10px] font-semibold uppercase tracking-wide text-fg">
              {splitTitle(def.title).name}
            </span>
            {selected && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--tint)]" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * One half of the screen: the chosen identity blown up with its ability and
 * deck, the roster to pick from, and the side's nameplate. The whole half is
 * tinted with the identity's faction colour, and its art drifts behind it.
 */
function SidePanel({
  side,
  value,
  onChange,
  isYou,
  difficulty,
}: {
  side: Side;
  value: CardCode;
  onChange: (code: CardCode) => void;
  isYou: boolean;
  difficulty: Difficulty;
}) {
  const def = getCard(value);
  const faction = FACTION_STYLE[def.factionCode];
  const { name, subtitle } = splitTitle(def.title);
  const deck = deckForIdentity(value);
  const corp = side === "corp";

  return (
    <section
      className={`home-side relative grid min-h-0 grid-rows-[auto_auto_auto] content-center gap-[clamp(10px,1.8vh,22px)] overflow-clip pb-4 pt-2.5 ${corp ? "max-lg:order-4" : "max-lg:order-2"}`}
      data-side={side}
      style={{ "--tint": faction.color, "--tilt-dir": corp ? -1 : 1 } as CSSProperties}
    >
      <div
        aria-hidden
        className="absolute inset-0 z-0 transition-[background] duration-[420ms]"
        style={{
          background: corp
            ? "radial-gradient(ellipse at 82% 40%, color-mix(in srgb, var(--tint) 26%, transparent), transparent 62%), linear-gradient(-105deg, color-mix(in srgb, var(--tint) 10%, transparent), transparent 58%)"
            : "radial-gradient(ellipse at 18% 40%, color-mix(in srgb, var(--tint) 26%, transparent), transparent 62%), linear-gradient(105deg, color-mix(in srgb, var(--tint) 10%, transparent), transparent 58%)",
        }}
      />
      <div
        aria-hidden
        className={`home-art absolute z-0 opacity-20 ${corp ? "home-art-offset" : ""}`}
        style={{
          backgroundImage: `url(${cardImageUrl(value)})`,
          maskImage: `linear-gradient(${corp ? "-100deg" : "100deg"}, #000 8%, transparent 78%)`,
          WebkitMaskImage: `linear-gradient(${corp ? "-100deg" : "100deg"}, #000 8%, transparent 78%)`,
        }}
      />

      {/* hero: the card and its dossier */}
      <div className={`relative z-[1] flex min-h-0 items-center gap-[clamp(14px,2vw,30px)] px-[clamp(26px,3.4vw,60px)] ${corp ? "flex-row-reverse" : ""}`}>
        <div className="home-card home-brackets relative aspect-[300/419] h-[clamp(190px,38vh,350px)] flex-none">
          <div key={value} className="home-swap h-full w-full overflow-hidden rounded-[3px]">
            <CardArt code={value} title={def.title} />
          </div>
          <i aria-hidden className="home-brackets absolute inset-0 rotate-180" />
        </div>
        <div key={value} className={`home-swap flex min-w-0 flex-col gap-2.5 ${corp ? "items-end text-right" : ""}`}>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-[var(--tint)]">
            <i aria-hidden className="h-2.5 w-2.5 rotate-45 bg-[var(--tint)]" />
            {faction.name}
          </div>
          <h2 className="text-[clamp(17px,2.1vw,28px)] font-bold leading-[1.08]">
            {name}
            {subtitle && <span className="mt-1 block text-[0.56em] font-semibold uppercase tracking-[0.1em] text-fg-muted">{subtitle}</span>}
          </h2>
          <CardText
            text={def.text?.trim() ? def.text : "No ability."}
            className={`max-w-[42ch] text-[clamp(12px,1.05vw,14px)] text-fg-soft ${
              corp ? "border-r-2 pr-3" : "border-l-2 pl-3"
            } border-[color-mix(in_srgb,var(--tint)_60%,transparent)]`}
          />
          {def.flavor && <p className="max-w-[42ch] text-xs italic text-fg-dim">“{def.flavor}”</p>}
          <div className="flex flex-wrap gap-2 text-[10px] uppercase tracking-wider text-fg-muted">
            <span className="border border-line bg-black/35 px-2 py-1">
              Deck <b className="font-semibold text-fg">{deck.name}</b>
            </span>
            <span className="border border-line bg-black/35 px-2 py-1">
              Cards <b className="font-semibold text-fg">{deckSize(deck)}</b>
            </span>
          </div>
        </div>
      </div>

      <div className="relative z-[1] mt-[clamp(22px,5vh,50px)]">
        <Roster side={side} value={value} onChange={onChange} />
      </div>

      {/* nameplate */}
      <div
        className={`relative z-[1] flex items-end gap-3.5 border-t border-[color-mix(in_srgb,var(--tint)_35%,transparent)] px-[clamp(26px,3.4vw,60px)] pt-2.5 ${
          corp ? "flex-row-reverse" : ""
        }`}
      >
        <span
          className={`home-nameplate ${isYou ? "home-nameplate-you" : ""} text-[clamp(22px,3.4vw,46px)] font-bold uppercase leading-none tracking-[0.16em]`}
        >
          {titleCase(side)}
        </span>
        <span
          className={`home-cut mb-1.5 border px-2.5 py-1 text-[10px] uppercase tracking-[0.2em] ${
            isYou ? "border-[var(--tint)] bg-[color-mix(in_srgb,var(--tint)_12%,transparent)] text-[var(--tint)]" : "border-line text-fg-dim"
          }`}
        >
          {isYou ? "You" : `AI · ${titleCase(difficulty)}`}
        </span>
      </div>
    </section>
  );
}

/** A segmented control: one of `options`, styled as the menu's chunky toggles. */
function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  tone,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  tone: (v: T) => string;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <h3 className="text-[10px] uppercase tracking-[0.24em] text-fg-dim">{label}</h3>
      <div className="flex w-full border border-line">
        {options.map((option, i) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`focus-ring flex-1 px-1 py-2 text-[11px] uppercase tracking-wider ${i > 0 ? "border-l border-line" : ""} ${
              option === value ? `font-bold text-ink ${tone(option)}` : "text-fg-muted hover:text-fg"
            }`}
          >
            {titleCase(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Home screen (spec §10.4): a character-select main menu. Runner on the left,
 * Corp on the right, each with its identity, that identity's ability and
 * deck, and a roster to pick from; the centre column holds which side you
 * play, the AI's difficulty, an optional seed and the start button. Each
 * identity plays its own preconstructed deck (spec §8, lib/deck.ts), so
 * there's no separate deck choice; a real deckbuilder is explicit v1 stretch
 * scope (spec §11). Starts from the last game's side, difficulty and
 * identities (lib/savedGame.ts).
 */
export function HomeScreen() {
  const [side, setSide] = useState<Side>("runner");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [seedText, setSeedText] = useState("");
  const [identities, setIdentities] = useState<IdentityChoice>(() => useGameStore.getState().identities);
  // Whether the jack-in sequence is playing; the game starts when it lands.
  const [jacking, setJacking] = useState(false);
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startGame = useGameStore((s) => s.startGame);
  const openHowToPlay = useHelpStore((s) => s.openHowToPlay);

  // The screen unmounts the moment the game starts, so the pending handoff has
  // to be dropped if anything else takes us away first.
  useEffect(
    () => () => {
      if (handoff.current) clearTimeout(handoff.current);
    },
    []
  );

  // Read from this browser's storage once mounted, not while rendering, so the prerendered page matches the first render.
  useEffect(() => {
    const setup = loadGameSetup();
    setSide(setup.side);
    setDifficulty(setup.difficulty);
    setIdentities(setup.identities);
  }, []);

  const seedInput = parseSeed(seedText);
  const seedError = seedInput.kind === "invalid" ? invalidSeedLabel(MAX_SEED, seedInput.reproSeed) : null;
  const aiSide: Side = side === "runner" ? "corp" : "runner";

  function handleStart() {
    // `handoff` too: `jacking` is stale until re-render, so a second click in the same tick would otherwise start a second game.
    if (seedInput.kind === "invalid" || jacking || handoff.current) return;
    // Rolled once, here: a random seed picked after the sequence would be a
    // different game from the one the screen just committed to.
    const seed = seedInput.kind === "seed" ? seedInput.seed : Math.floor(Math.random() * 1_000_000);
    setJacking(true);
    handoff.current = setTimeout(() => startGame(side, difficulty, seed, identities), jackInHandoffMs(prefersReducedMotion()));
  }

  return (
    <main
      className={`home font-display relative grid min-h-dvh w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-clip lg:h-dvh ${jacking ? "jacking pointer-events-none" : ""}`}
      aria-busy={jacking}
    >
      <div aria-hidden className="home-scanlines pointer-events-none fixed inset-0 z-[90]" />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[90]"
        style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 45%, rgba(0,0,0,.75) 100%)" }}
      />

      <header className="home-chrome relative z-40 flex items-center justify-between gap-4 px-6 pb-2.5 pt-3.5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[clamp(16px,2vw,24px)] font-bold uppercase tracking-[0.26em]">
            Netrunner <span className="text-accent">vs.</span> AI
          </h1>
          <span className="hidden text-[10px] uppercase tracking-[0.22em] text-fg-dim sm:inline">Select combatants // sys.gateway</span>
        </div>
      </header>

      <div className="relative grid min-h-0 grid-cols-1 lg:grid-cols-[1fr_clamp(210px,20vw,290px)_1fr]">
        <SidePanel
          side="runner"
          value={identities.runner}
          onChange={(runner) => setIdentities((i) => ({ ...i, runner }))}
          isYou={side === "runner"}
          difficulty={difficulty}
        />

        {/* Stacked on a narrow window, the middle column's pieces join the stack in
            reading order (`max-lg:contents`, then `order`): which side you play,
            the two sides with VS between them, then the AI and Jack in last. */}
        <div className="relative z-[2] flex flex-col items-center justify-center gap-3.5 px-1.5 pb-4 pt-2.5 max-lg:contents">
          <div
            aria-hidden
            className="absolute inset-y-0 -inset-x-[22px] hidden lg:block"
            style={{
              background: "linear-gradient(to bottom, rgba(7,9,14,0), rgba(7,9,14,.9) 22%, rgba(7,9,14,.9) 78%, rgba(7,9,14,0))",
              clipPath: "polygon(22px 0, 100% 0, calc(100% - 22px) 100%, 0 100%)",
            }}
          />

          <div className="relative z-[1] flex w-full flex-col items-center gap-3.5 max-lg:contents">
            <div className="home-chrome w-full max-lg:order-1 max-lg:px-6 max-lg:pt-2">
              <Segmented
                label="You play"
                options={["runner", "corp"] as const}
                value={side}
                onChange={setSide}
                tone={(v) => (v === "runner" ? "bg-runner-blue" : "bg-corp-red")}
              />
            </div>

            <div
              aria-hidden
              className="home-vs grid aspect-square rotate-45 place-items-center justify-self-center border border-line max-lg:order-3"
              style={{ background: "linear-gradient(135deg, rgba(0,209,255,.14), rgba(255,59,56,.14))" }}
            >
              <span className="-rotate-45 text-[clamp(20px,2.4vw,32px)] font-bold tracking-wide drop-shadow-[0_0_20px_rgba(255,255,255,.35)]">VS</span>
            </div>

            <div className="home-chrome flex w-full flex-col items-center gap-3.5 max-lg:order-5 max-lg:px-6 max-lg:pb-4">
              <Segmented label={`${titleCase(aiSide)} AI`} options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} tone={() => "bg-accent"} />

              <div className="flex w-full flex-col items-center gap-1.5">
                <div className={`flex w-full border bg-black/40 ${seedError ? "border-red-400" : "border-line"}`}>
                  <label htmlFor="seed" className="grid place-items-center border-r border-line px-2.5 text-[10px] uppercase tracking-[0.16em] text-fg-dim">
                    Seed
                  </label>
                  <input
                    id="seed"
                    type="text"
                    inputMode="numeric"
                    placeholder="random"
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                    aria-invalid={seedError !== null}
                    aria-describedby={seedError ? "seed-error" : undefined}
                    className="focus-ring min-w-0 flex-1 bg-transparent p-2 text-xs text-fg placeholder:text-fg-dim"
                  />
                </div>
                {seedError && (
                  <span id="seed-error" className="text-center text-[11px] text-red-400">
                    {seedError}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleStart}
                disabled={seedError !== null}
                className="home-jack home-cut focus-ring mt-1 w-full bg-accent px-2 py-4 text-sm font-bold uppercase tracking-[0.22em] text-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
              >
                Jack in
              </button>
              <p className="text-center text-[10px] uppercase tracking-wider text-fg-dim">
                {getCard(identities[side]).title.split(":")[0]} vs. {getCard(identities[aiSide]).title.split(":")[0]} AI
              </p>
              <button
                type="button"
                onClick={openHowToPlay}
                className="home-howto focus-ring w-full border border-accent/70 bg-accent/10 px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent transition hover:bg-accent/20"
              >
                New to Netrunner? How to play
              </button>
            </div>
          </div>
        </div>

        <SidePanel
          side="corp"
          value={identities.corp}
          onChange={(corp) => setIdentities((i) => ({ ...i, corp }))}
          isYou={side === "corp"}
          difficulty={difficulty}
        />
      </div>

      <footer className="home-chrome relative z-[95] flex items-center justify-between gap-4 border-t border-line/60 px-6 pb-3 pt-2.5 text-[10px] uppercase tracking-wider text-fg-dim">
        <span className="hidden sm:inline">← → Select · ↵ Jack in</span>
        <span className="text-[11px] normal-case leading-relaxed tracking-normal text-fg-muted sm:text-xs">
          <strong className="font-semibold text-fg">Unofficial fan project.</strong> Android: Netrunner is © Fantasy Flight Games / Wizards of the Coast.
          Netrunner is currently developed by Null Signal Games. This project is not associated with, produced by, or endorsed by either. System Gateway is a
          free print-and-play product —{" "}
          <a href="https://nullsignal.games" className="text-accent underline hover:brightness-110" target="_blank" rel="noreferrer">
            consider supporting Null Signal Games
          </a>
          . Card art © Null Signal Games and its artists. This project is free and{" "}
          <a href="https://github.com/Husky-Labs/Netrunner-Arena" className="text-accent underline hover:brightness-110" target="_blank" rel="noreferrer">
            open source
          </a>
          . Will never be monetized.
        </span>
      </footer>
      <HowToPlay withGlossary />
      {jacking && (
        <div aria-hidden className="home-jackfx">
          <div className="home-jf-black" />
          <div className="home-jf-grid" />
          <div className="home-jf-status font-mono">
            <p>Link established</p>
            <p>Uploading {deckForIdentity(identities[side]).name}</p>
            <p>Handshake ok</p>
          </div>
          <div className="home-jf-flash" />
        </div>
      )}

      <div
        aria-hidden
        className="home-chrome h-[5px] opacity-50"
        style={{ background: "repeating-linear-gradient(-45deg, #e0a72e 0 9px, #0b0e14 9px 18px)" }}
      />
    </main>
  );
}
