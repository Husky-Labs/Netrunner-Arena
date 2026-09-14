import { getCard, type CardCode } from "@netrunner/data";
import type { GameEvent } from "../actions/types.js";
import { getCardScript } from "../cards/registry.js";
import { resolveEffect } from "../effects/resolve.js";
import { mulliganPrompt, takeMulligan } from "../phases/mulligan.js";
import { advance, type TurnPhase } from "../phases/turn.js";
import { newCardInstance, type CardInstance, type ZoneRef } from "./card.js";
import { allocateInstanceId, type InstanceId, type ServerId } from "./ids.js";
import { BASE_MEMORY_UNITS, STARTING_CREDITS, STARTING_HAND_SIZE, type CorpState, type RunnerState } from "./player.js";
import type { Prompt } from "./prompt.js";
import type { RunState } from "./run.js";
import { newCentralServer, type Server } from "./server.js";
import type { Side } from "./side.js";
import { seedRng, shuffle, type RngState } from "../util/rng.js";

export type { Side };

/** A card's triggered ability that matched an event but hasn't resolved yet (see `GameState.pendingTriggers`). */
export interface PendingTrigger {
  event: GameEvent;
  cardId: InstanceId;
  owner: Side;
  /** Index into the card script's `triggers`. */
  triggerIndex: number;
  /** Set for a `persistsIfTrashed` trigger (RunState.persistentTriggers): skips the usual "source card must still be active" check in `resolveTrigger`. */
  bypassActiveCheck?: boolean;
  /** Paired with `bypassActiveCheck`: the server the source card was accessed from when trashed, passed through as `EffectContext.frozenSelfServerId`. */
  frozenServerId?: ServerId;
}

export interface GameState {
  /** Bumped whenever the shape of GameState changes; serialize()/deserialize() are versioned. */
  version: number;
  rng: RngState;
  nextInstanceSeq: number;
  turn: { activePlayer: Side; turnNumber: number; phase: TurnPhase };
  corp: CorpState;
  runner: RunnerState;
  /** Normalized store — every CardInstance in the game, keyed by id. Zone arrays elsewhere hold ids into this table. */
  cards: Record<InstanceId, CardInstance>;
  run: RunState | null;
  pendingPrompt: Prompt | null;
  /**
   * Triggers waiting behind `pendingPrompt`: they resolve, in order, once it's
   * answered (effects/triggers.ts's `fireTriggers`), so a second prompt never
   * replaces a first one still being decided — e.g. Pantograph's install
   * choice after a steal while a later card in the same breach is waiting on
   * a trash decision.
   */
  pendingTriggers: PendingTrigger[];
  winner: Side | "draw" | null;
}

export const GAME_STATE_VERSION = 3;

export interface GameSetup {
  seed: number;
  corp: { identityCode: CardCode; deckCodes: CardCode[] };
  runner: { identityCode: CardCode; deckCodes: CardCode[] };
  /**
   * Each player's mulligan decided up front (CR §1.6.6), skipping the
   * "mulligan" prompts so the game starts in the Corp's first turn. For
   * tests, which mostly want to start there. Left out, as the app and the
   * sim do, the Corp and then the Runner are asked.
   */
  mulligan?: { corp: boolean; runner: boolean };
}

class InstanceAllocator {
  constructor(
    private seq: number,
    private readonly cards: Record<InstanceId, CardInstance>
  ) {}

  place(code: CardCode, zone: ZoneRef): InstanceId {
    const { id, nextSeq } = allocateInstanceId(this.seq);
    this.seq = nextSeq;
    this.cards[id] = newCardInstance(id, code, zone);
    return id;
  }

  get nextSeq(): number {
    return this.seq;
  }
}

/** CR §1.6 setup: bank credits, shuffle decks, draw opening hands, mulligans, Corp goes first. */
export function newGame(setup: GameSetup): GameState {
  const cards: Record<InstanceId, CardInstance> = {};
  const alloc = new InstanceAllocator(0, cards);
  let rng = seedRng(setup.seed);

  const corpIdentityId = alloc.place(setup.corp.identityCode, { kind: "identity", side: "corp" });
  const corpShuffle = shuffle(setup.corp.deckCodes, rng);
  rng = corpShuffle.state;
  const corpDeckIds = corpShuffle.result.map((code) => alloc.place(code, { kind: "rd" }));
  const corpHand = corpDeckIds.slice(0, STARTING_HAND_SIZE);
  const corpRest = corpDeckIds.slice(STARTING_HAND_SIZE);
  for (const id of corpHand) cards[id]!.zone = { kind: "hq" };

  const runnerIdentityId = alloc.place(setup.runner.identityCode, { kind: "identity", side: "runner" });
  const runnerShuffle = shuffle(setup.runner.deckCodes, rng);
  rng = runnerShuffle.state;
  const runnerDeckIds = runnerShuffle.result.map((code) => alloc.place(code, { kind: "stack" }));
  const runnerHand = runnerDeckIds.slice(0, STARTING_HAND_SIZE);
  const runnerRest = runnerDeckIds.slice(STARTING_HAND_SIZE);
  for (const id of runnerHand) cards[id]!.zone = { kind: "grip" };

  const runnerIdentityDef = getCard(setup.runner.identityCode);
  const runnerBaseLink =
    runnerIdentityDef.typeCode === "identity" ? (runnerIdentityDef.baseLink ?? 0) : 0;

  const servers: Record<ServerId, Server> = {
    hq: newCentralServer("hq"),
    rd: newCentralServer("rd"),
    archives: newCentralServer("archives"),
  };

  const corp: CorpState = {
    side: "corp",
    credits: STARTING_CREDITS,
    clicks: 0,
    tags: 0,
    identity: corpIdentityId,
    agendaPoints: 0,
    handSizeModifier: 0,
    badPublicity: 0,
    hq: corpHand,
    rd: corpRest,
    archivesFaceUp: [],
    archivesFaceDown: [],
    scoreArea: [],
    servers,
    nextRemoteSeq: 0,
    setAside: [],
    agendaPointsScoredThisTurn: 0,
    cannotScoreThisTurn: false,
  };

  const runner: RunnerState = {
    side: "runner",
    credits: STARTING_CREDITS,
    clicks: 0,
    tags: 0,
    identity: runnerIdentityId,
    agendaPoints: 0,
    handSizeModifier: 0,
    coreDamage: 0,
    // Base MU is 4 unless an identity specifies otherwise (CR §1.20.2); none
    // of the four System Gateway Runner identities do.
    memoryUnits: { available: BASE_MEMORY_UNITS, used: 0 },
    link: runnerBaseLink,
    stack: runnerRest,
    grip: runnerHand,
    heap: [],
    scoreArea: [],
    rig: { programs: [], hardware: [], resources: [] },
    setAside: [],
    madeSuccessfulRunThisTurn: false,
    madeSuccessfulRunLastTurn: false,
    ranServersThisTurn: [],
  };

  let initial: GameState = {
    version: GAME_STATE_VERSION,
    rng,
    nextInstanceSeq: alloc.nextSeq,
    turn: { activePlayer: "corp", turnNumber: 1, phase: "corp-turn-begin" },
    corp,
    runner,
    cards,
    run: null,
    pendingPrompt: null,
    pendingTriggers: [],
    winner: null,
  };

  // Identities are never "installed" via the install action, but a script's
  // onInstall effect is the natural place for an identity's permanent,
  // start-of-game static (e.g. Haas-Bioroid: Precision Design's +1 max hand
  // size) — resolve it once here, for both sides, before anything else.
  const corpOnInstall = getCardScript(setup.corp.identityCode)?.onInstall;
  if (corpOnInstall) initial = resolveEffect(initial, corpOnInstall, { selfId: corpIdentityId }).state;
  const runnerOnInstall = getCardScript(setup.runner.identityCode)?.onInstall;
  if (runnerOnInstall) initial = resolveEffect(initial, runnerOnInstall, { selfId: runnerIdentityId }).state;

  // CR §1.6.6: the Corp, then the Runner, may take a mulligan. Unless the
  // setup decided them already, the Corp is asked first.
  if (setup.mulligan) {
    if (setup.mulligan.corp) initial = takeMulligan(initial, "corp");
    if (setup.mulligan.runner) initial = takeMulligan(initial, "runner");
  } else {
    initial = { ...initial, pendingPrompt: mulliganPrompt("corp") };
  }

  // CR §5.6.1: the Corp's draw phase (gain clicks, mandatory draw) happens
  // automatically before the action phase — run the system phases forward
  // so a freshly-dealt game already has 3 clicks and its first card drawn.
  // `advance()` pauses after each step with events (for triggers, which a
  // new game doesn't fire), so keep going until it stops making progress.
  // A pending mulligan prompt stops it before the Corp's turn begins;
  // answering the Runner's runs it then.
  for (let i = 0; i < 100; i++) {
    const advanced = advance(initial);
    initial = advanced.state;
    if (advanced.events.length === 0) break;
  }
  return initial;
}
