import type { InstallDestination } from "../actions/types.js";
import type { InstanceId, ServerId } from "../state/ids.js";
import type { Side } from "../state/side.js";

/** Conditions are data too — evaluated against state, no closures (spec §7.2). */
export type Condition =
  | { kind: "clicksRemaining"; side: Side; atLeast: number }
  | { kind: "runnerTagged" }
  | { kind: "runnerCreditsAtMost"; amount: number }
  | { kind: "hqNonEmpty" }
  | { kind: "archivesFaceDownNonEmpty" }
  | { kind: "madeSuccessfulRunThisTurn" }
  | { kind: "madeSuccessfulRunLastTurn" }
  /** Reads the virus counter count off the *source* card (EffectContext.selfId) — e.g. Tranquilizer's "if there are 3 or more hosted virus counters". */
  | { kind: "selfVirusCounterAtLeast"; amount: number }
  /** Reads the credit counter count off the *source* card — e.g. "when it is empty" (Nico Campaign, Telework Contract, Regolith Mining License). */
  | { kind: "selfCreditCounterAtMost"; amount: number }
  /** Reads the advancement counter count off the *source* card — e.g. Pharos's "+5 strength while there are 3 or more hosted advancement counters". */
  | { kind: "selfAdvancementCounterAtLeast"; amount: number }
  /** True if the *source* card (an installed piece of ice) is protecting a remote server — e.g. Palisade's "+2 strength while protecting a remote server". */
  | { kind: "selfProtectingRemote" }
  /** True if there's an active run whose target is the server the *source* card (ice or root) is installed in — e.g. "whenever the Runner approaches this server" (Manegarm Skunkworks, Anoetic Void), paired with the `approached-server` event window. */
  | { kind: "selfServerIsRunTarget" }
  /** True if the triggering event's server (`EffectContext.eventServerId`) matches the server the *source* card is installed in — e.g. Malapert Data Vault: "whenever you score an agenda from the root of THIS SERVER". */
  | { kind: "selfServerEqualsEventServer" }
  /** True if the *source* card used a break ability this turn — e.g. Mayfly, which is trashed when a run it broke subroutines in ends. */
  | { kind: "selfUsedBreakAbilityThisTurn" }
  /** Reads `EffectContext.eventAccessCount` — e.g. Zahya Sadeghi only spends her once-per-turn gain on a run that accessed something. */
  | { kind: "eventAccessCountAtLeast"; amount: number }
  /** At least `amount` pieces of ice installed across all servers — e.g. Tāo Salonga needs two to swap. */
  | { kind: "installedIceAtLeast"; amount: number }
  /** At least one of HQ, R&D and Archives hasn't been run this turn — e.g. Red Team's "run a central server you have not run this turn". */
  | { kind: "centralServerNotRunThisTurn" }
  /** True if the *source* card fits in the Runner's free memory units, as any card that isn't a program does — e.g. trashing programs to install one stops once it fits. */
  | { kind: "selfFitsInMemory" }
  | { kind: "not"; condition: Condition };

/** Where `chooseCards` finds the cards to choose from. */
export type CardPool =
  /** The Corp's hand, never including the card resolving the effect (Sprint and Hansei Review are still in HQ while they resolve). */
  | { zone: "hq" }
  /** Archives, faceup and facedown. */
  | { zone: "archives" }
  /** A search of R&D for non-agenda cards; one option per distinct card. */
  | { zone: "rdNonAgenda" }
  | { zone: "installedRunner"; cardTypes?: readonly ("program" | "hardware" | "resource")[] }
  | { zone: "installedCorp"; excludeInstalledThisTurn?: boolean }
  | { zone: "installedIce"; unrezzedOnly?: boolean; excludeId?: InstanceId }
  /** The other cards, root and ice, in the server the source card (EffectContext.selfId) is installed in; with `iceOnly`, just its ice. */
  | { zone: "selfServer"; iceOnly?: boolean }
  /** HQ (never the card resolving the effect) and Archives, faceup and facedown — only `cardTypes`, if given. */
  | { zone: "hqOrArchives"; cardTypes?: readonly ("agenda" | "asset" | "upgrade" | "ice")[] };

/** What `chooseCards` does to each card chosen. */
export type CardAction =
  /** To its owner's discard pile; a Corp card leaving HQ or R&D goes to Archives facedown. */
  | { kind: "trash" }
  | { kind: "moveToRD" }
  /** `reveal` for a card found by searching R&D. */
  | { kind: "moveToHQ"; reveal?: boolean }
  | { kind: "advance"; amount: number }
  | { kind: "rezIgnoringCost" }
  /** The first half of "swap 2 pieces of ice": choose the second, then swap them. */
  | { kind: "chooseIceToSwapWith" }
  | { kind: "swapIceWith"; iceId: InstanceId }
  /** A Corp card, paying its install cost, into whichever legal destination it can afford the chooser picks — asked with a `choice`, so `count: 1`. */
  | { kind: "install" }
  /** The second half of `install`: into `destination`. */
  | { kind: "installTo"; destination: InstallDestination }
  /** A piece of ice, directly inward of the source ice (EffectContext.selfId), ignoring all costs — Brân 1.0. */
  | { kind: "installIceInwardOfSelf" };

/**
 * Effects are data, not closures (spec §7.2) — the engine interprets them.
 * This is the working vocabulary for M5; extend it as real card text needs
 * a new primitive, rather than speculatively building every kind the spec
 * table mentions up front.
 */
export type Effect =
  | { kind: "endTheRun" }
  /** The Runner jacks out mid-encounter, where the card allows it (Karunā): the run ends unsuccessfully. */
  | { kind: "jackOut" }
  | { kind: "gainCredits"; side: Side; amount: number }
  | { kind: "loseCredits"; side: Side; amount: number }
  /** The Runner pays credits as a cost ("unless the Runner pays X"). Unlike `loseCredits`, it spends the run's credits (`RunState.runCredits`) before the credit pool. */
  | { kind: "payRunnerCredits"; amount: number }
  | { kind: "netDamage"; amount: number }
  /** Diviner: net damage, then end the run if any card trashed by it has an odd printed play/install cost (0 doesn't count). */
  | { kind: "netDamageThenEndRunIfOddCost"; amount: number }
  /** `base` plus 1 per advancement counter on the *source* card (EffectContext.selfId) — e.g. Urtica Cipher. */
  | { kind: "netDamagePerSelfAdvancementCounter"; base: number }
  /** `base` plus 1 per advancement counter on the *source* card — e.g. Clearinghouse's "1 meat damage for each hosted advancement counter". */
  | { kind: "meatDamagePerSelfAdvancementCounter"; base: number }
  | { kind: "meatDamage"; amount: number }
  | { kind: "drawCards"; side: Side; amount: number }
  | { kind: "gainClicks"; side: Side; amount: number }
  | { kind: "loseClicks"; side: Side; amount: number }
  | { kind: "giveTag"; amount: number }
  | { kind: "removeTag"; amount: number }
  | { kind: "modifyMaxHandSize"; side: Side; amount: number }
  /** Permanently raises the Runner's available memory units — e.g. a console's printed "+1 mu" (applied once at install, since nothing in this card pool removes it afterward). */
  | { kind: "modifyMaxMemoryUnits"; amount: number }
  /** Shuffles R&D — e.g. after Sprint or Longevity Serum puts cards into it, or after searching it. */
  | { kind: "shuffleRD" }
  /** Reads the virus counter count off the *source* card (EffectContext.selfId) — e.g. Fermenter's "gain 2 credits for each hosted virus counter." */
  | { kind: "gainCreditsPerSelfVirusCounter"; side: Side; perCounter: number }
  /** Places `amount` virus counters on the source card itself (EffectContext.selfId). */
  | { kind: "addVirusCounterToSelf"; amount: number }
  /** Derezzes the ice the source card (EffectContext.selfId) is hosted on — e.g. Tranquilizer. No-op if not hosted on anything. */
  | { kind: "derezHostIce" }
  /** Places a virus counter on EffectContext.eventCardId — e.g. Cookbook reacting to "you install a virus program". No-op if that card isn't a Virus (context-free — the check reads the live card, not the event). */
  | { kind: "addVirusCounterToEventCard"; amount: number }
  /** Places `amount` credit counters on the source card (EffectContext.selfId) — e.g. "when you rez this asset, load N credits onto it". */
  | { kind: "loadCreditsToSelf"; amount: number }
  /** Moves up to `amount` credit counters from the source card to `side`'s credit pool. */
  | { kind: "takeCreditsFromSelf"; side: Side; amount: number }
  /** Moves every credit counter on the source card to `side`'s credit pool (e.g. Pennyshaver's "take all credits from it"). */
  | { kind: "takeAllCreditsFromSelf"; side: Side }
  /** Trashes the source card itself, to whichever discard pile its owner uses. */
  | { kind: "trashSelf" }
  /** Neurospike: "Do X net damage, X = the sum of printed agenda points on agendas you scored this turn." */
  | { kind: "netDamageEqualToAgendaPointsScoredThisTurn" }
  /** Luminal Transubstantiation: "You cannot score agendas for the remainder of the turn." */
  | { kind: "lockScoringThisTurn" }
  | { kind: "sequence"; effects: readonly Effect[] }
  | { kind: "ifThen"; condition: Condition; then: Effect; else?: Effect }
  /**
   * A genuine player decision among qualitatively different outcomes (spec
   * §6.6's prompt system, generalized) — e.g. Wildcat Strike's "resolve 1 of
   * the following of the Corp's choice", or a subroutine like Ballista's
   * "trash 1 installed program or end the run". Sets a pendingPrompt and
   * pauses; `resolve-prompt` with the chosen option's `id` resumes by
   * resolving that option's `effect`. For choosing specific cards, use
   * `chooseCards`.
   */
  | {
      kind: "choice";
      side: Side;
      /** A label, like `text`, may say `{advancement}`: the source card's advancement counters when the prompt comes up (Clearinghouse's damage). */
      options: readonly { id: string; label: string; effect: Effect }[];
      /** Heads the prompt when "choose one" would say too little — e.g. "Jailbreak: choose a server to run". */
      text?: string;
    }
  /**
   * "Choose N cards from somewhere and do something to each" — Sprint's
   * "shuffle 2 cards from HQ into R&D", Retribution's "trash 1 installed
   * program or piece of hardware", Longevity Serum's "trash any number of
   * cards from HQ". A "choose-card" prompt asks for one card at a time
   * (each option's id is the card's instance id) until `count` are chosen
   * or the pool runs out; `optional` adds a "done" option for "you may",
   * "up to" and "any number"; `until` ends the choosing as soon as it holds,
   * checked before each choice. `afterwards` resolves once choosing is over,
   * however it ended — e.g. shuffling R&D. `text` heads the prompt. An
   * action that itself asks for a choice (`chooseIceToSwapWith`) should
   * come with `count: 1`, since the choosing can't continue past it.
   */
  | {
      kind: "chooseCards";
      side: Side;
      pool: CardPool;
      action: CardAction;
      count: number;
      optional?: boolean;
      until?: Condition;
      text: string;
      afterwards?: Effect;
    }
  /** Internal continuation of `chooseCards`: apply `action` to one chosen card, as chosen by `side`. */
  | { kind: "applyCardAction"; cardId: InstanceId; action: CardAction; side: Side }
  /** Internal continuation of `installTo`, once the Corp is done trashing cards in the server: pays the source card's install cost and resolves its on-install effect. */
  | { kind: "finishCorpInstall" }
  /**
   * "You may install 1 [eligible type] card from your grip" with no click
   * cost (e.g. Pantograph) — the card's install cost is still paid. A real
   * choice among whichever grip cards are currently eligible and
   * affordable (dynamically computed at resolution time, unlike `choice`'s
   * static option list), or "decline". Trojan cards are excluded from
   * eligibility: installing one also needs a host-ice choice, a second
   * layer of decision this effect doesn't build (see
   * docs/RULES_QUESTIONS.md). No-ops (no prompt) if nothing is eligible.
   */
  | { kind: "installFromGrip"; side: Side; cardTypes?: readonly ("program" | "hardware" | "resource")[] }
  /** Internal continuation used by `installFromGrip`'s own generated choice options — not meant to appear in card scripts directly. */
  | { kind: "installGripCard"; cardId: InstanceId }
  /**
   * Installs a Runner card from where it waits (the grip, or the stack for
   * Mutual Favor), paying its install cost, in CR §8.5.16's order. A program
   * that doesn't fit first has the Runner trash installed programs, hosted
   * ones included, one choice at a time until it does (CR §8.5.6c): a
   * `chooseCards` over the rig's programs. Then the cost is paid, the card is
   * installed (on `hostTarget`, for a Trojan) and its on-install effect
   * resolves, then `afterwards`. Callers check first that it can be paid for
   * and made room for (`canMakeRoomFor`).
   */
  | { kind: "installRunnerCard"; cardId: InstanceId; hostTarget?: InstanceId; afterwards?: Effect }
  /** Internal continuation of `installRunnerCard`, once the card fits. */
  | { kind: "finishRunnerInstall"; cardId: InstanceId; hostTarget?: InstanceId; afterwards?: Effect }
  /** Shuffles the stack, e.g. once Mutual Favor's search is over. */
  | { kind: "shuffleStack" }
  /**
   * Mutual Favor: "Search your stack for 1 icebreaker and reveal it
   * (shuffle after). If you made a successful run this turn, you may
   * install that program. If you do not, add it to your grip." The Runner
   * picks which icebreaker (one option per distinct card), then — if they
   * made a successful run and can pay for it and fit it — whether to
   * install it, paying its install cost, or add it to the grip. The stack
   * is shuffled either way.
   */
  | { kind: "searchStackForIcebreaker" }
  /** Internal continuations of `searchStackForIcebreaker` — not meant to appear in card scripts directly. */
  | { kind: "revealStackIcebreaker"; cardId: InstanceId }
  | { kind: "installStackCard"; cardId: InstanceId }
  | { kind: "addStackCardToGrip"; cardId: InstanceId }
  /**
   * Initiates a run as part of resolving a card's own effect (e.g. Jailbreak
   * "Run HQ or R&D", Red Team's click ability, Conduit's "Run R&D") —
   * distinct from the player-issued `run` action. `servers` picks the
   * target: a fixed server, or a set requiring a real Runner choice (via
   * the `choice` effect) among whichever of those is currently valid.
   * `accessBonus` sets the resulting run's `RunState.accessCountModifier`.
   * `onSuccess`, if given, becomes that run's `RunState.onSuccessEffect`
   * (spec/CR §11.4: resolves right when the run becomes successful, before
   * the breach) — e.g. "if successful, draw 1 card" or "access 1
   * additional card". No-ops if no target server is currently valid (e.g.
   * Red Team when every central has already been run this turn).
   */
  | {
      kind: "runEffect";
      servers: { fixed: ServerId } | "any" | "hqOrRd" | "centralNotRunThisTurn";
      /** A fixed number, or `"selfVirusCounters"` to read it live off the source card at activation time — e.g. Conduit: "access X additional cards, X = hosted virus counters". */
      accessBonus?: number | "selfVirusCounters";
      /** Sets the resulting run's `RunState.rezCostModifier` — e.g. Tread Lightly: "the rez cost of each piece of ice is increased by 3 credits" during that run. */
      rezCostModifier?: number;
      /** Sets the resulting run's `RunState.runCredits` — e.g. Overclock's 5 credits, spendable only during that run. */
      runCredits?: number;
      onSuccess?: Effect;
    }
  /**
   * Manegarm Skunkworks: "end the run unless they either spend [click]
   * [click] or pay X credits." A real Runner choice — "decline and end
   * the run" is always offered even if a payment path is affordable (the
   * Runner might prefer to just bail); an unaffordable payment path is
   * left off the option list entirely rather than offered and rejected.
   */
  | { kind: "endRunUnlessRunnerPaysClicksOrCredits"; clicks: number; credits: number }
  /**
   * Anoetic Void: "you may pay X credits and trash Y cards from HQ. If you
   * do, end the run." A real Corp choice, offered only when both parts of
   * the cost are affordable; the Corp then chooses which HQ cards to trash.
   */
  | { kind: "corpMayPayAndTrashHQToEndRun"; credits: number; trashCount: number }
  /** Funhouse's subroutine: "Give the Runner 1 tag unless they pay X credits." Omits the "pay" option entirely if unaffordable — the tag then always applies. */
  | { kind: "giveTagUnlessRunnerPays"; tagAmount: number; credits: number }
  /** Zahya Sadeghi: "gain 1 credit for each time you accessed a card during that run" — reads `EffectContext.eventAccessCount`, populated from the triggering event (e.g. run-complete). */
  | { kind: "gainCreditsEqualToEventAccessCount"; side: Side }
  /** Ansel 1.0: "The Runner cannot steal or trash Corp cards for the remainder of this run." No-op if no run is active. */
  | { kind: "preventStealAndTrashForRun" };
