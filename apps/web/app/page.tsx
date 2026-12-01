"use client";

import { decidingSide, explainCardUnavailable, legalActions, revealedView, view, type InstanceId, type Side } from "@netrunner/engine";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { actionsForCard, handPickPrompt, handPicks, legalCardIds, promptActions, promptCardIds } from "../lib/actionMatch";
import { loadSavedGame } from "../lib/savedGame";
import { useHelpStore } from "../lib/helpStore";
import { canRewind, useGameStore } from "../lib/store";
import { BOARD_CARD_MAX, compactPilesWidth, tableCssVars, tableMetrics } from "../lib/tableLayout";
import { useElementSize } from "../lib/useElementSize";
import { AccessPanel } from "../components/AccessPanel";
import { ActionMenu } from "../components/ActionMenu";
import { TargetReticle } from "../components/TargetReticle";
import { AiReveal } from "../components/AiReveal";
import { HandPeek, RigArea, ServerRow } from "../components/Board";
import { GameOverScreen } from "../components/GameOverScreen";
import { HandFan } from "../components/HandFan";
import { FirstGameHint } from "../components/FirstGameHint";
import { GlossaryDrawer } from "../components/GlossaryDrawer";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { HomeScreen } from "../components/HomeScreen";
import { HoverZoom } from "../components/HoverZoom";
import { HowToPlay } from "../components/HowToPlay";
import { RunnerPiles } from "../components/Piles";
import { PileViewer } from "../components/PileViewer";
import { PlayerAvatar } from "../components/PlayerAvatar";
import { PromptBar } from "../components/PromptBar";
import { RunResult } from "../components/RunResult";
import { ScoreMoment } from "../components/ScoreMoment";
import { RunScene } from "../components/RunScene";
import { useRunZoom } from "../lib/useRunZoom";
import { tableModes } from "../lib/tableModes";
import { TableMenu } from "../components/TableMenu";
import { Toasts } from "../components/Toasts";
import { TurnBanner } from "../components/TurnBanner";
import { TurnControls } from "../components/TurnControls";
import { TurnRecap } from "../components/TurnRecap";

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A faint wash of a side's color bleeding in from that side's edge of the table. */
function halfWash(side: Side, edge: "top" | "bottom"): string {
  const direction = edge === "top" ? "bg-gradient-to-b" : "bg-gradient-to-t";
  return `${direction} ${side === "corp" ? "from-corp-red/[0.07]" : "from-runner-blue/[0.07]"} to-transparent`;
}

export default function Page() {
  // Whether a game saved before a reload or a closed tab has been looked for (lib/savedGame.ts). Until then nothing is drawn, so the home screen doesn't flash up before the game comes back.
  const [checkedSave, setCheckedSave] = useState(false);
  useEffect(() => {
    const saved = loadSavedGame();
    if (saved && useGameStore.getState().phase === "home") useGameStore.getState().resumeGame(saved);
    setCheckedSave(true);
  }, []);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Once the game is over: whether the result has been put aside to look over the final table.
  const [reviewingTable, setReviewingTable] = useState(false);
  // The card width each half of the table would fit on its own; both draw at the smaller (`ServerRow`, `RigArea`).
  const [serverFit, setServerFit] = useState(BOARD_CARD_MAX);
  const [rigFit, setRigFit] = useState(BOARD_CARD_MAX);
  const onServerFit = useCallback((w: number) => setServerFit(w), []);
  const onRigFit = useCallback((w: number) => setRigFit(w), []);
  const phase = useGameStore((s) => s.phase);
  const gameState = useGameStore((s) => s.gameState);
  const humanSide = useGameStore((s) => s.humanSide);
  // A run's result stays on screen after the run itself has ended.
  const runResultUp = useGameStore((s) => s.runBeats.length > 0);
  const difficulty = useGameStore((s) => s.difficulty);
  const log = useGameStore((s) => s.log);
  const selectedCardId = useGameStore((s) => s.selectedCardId);
  const picks = useGameStore((s) => s.pickedHandCards);
  const selectCard = useGameStore((s) => s.selectCard);
  const runConfirm = useGameStore((s) => s.runConfirm);
  const confirmPendingRun = useGameStore((s) => s.confirmPendingRun);
  const cancelPendingRun = useGameStore((s) => s.cancelPendingRun);
  const rewindToTurnStart = useGameStore((s) => s.rewindToTurnStart);
  const rewindOffered = useGameStore(canRewind);
  const goHome = useGameStore((s) => s.goHome);
  const highlightedCardIds = useGameStore((s) => s.highlightedCardIds);
  const previewingTarget = useGameStore((s) => s.targetPreviewId !== null);
  const runBeatsShowing = useGameStore((s) => s.runBeats.length > 0);
  const openPile = useGameStore((s) => s.openPile);
  const glossary = useGameStore((s) => s.glossary);
  const openGlossary = useGameStore((s) => s.openGlossary);
  const closeGlossary = useGameStore((s) => s.closeGlossary);
  const showCardKey = useGameStore((s) => s.showCardKey);
  const toggleCardKey = useGameStore((s) => s.toggleCardKey);
  const showTurnRecap = useGameStore((s) => s.showTurnRecap);
  const setShowTurnRecap = useGameStore((s) => s.setShowTurnRecap);
  const aiSpeed = useGameStore((s) => s.aiSpeed);
  const setAiSpeed = useGameStore((s) => s.setAiSpeed);
  const showHints = useHelpStore((s) => s.showHints);
  const setShowHints = useHelpStore((s) => s.setShowHints);
  const openHowToPlay = useHelpStore((s) => s.openHowToPlay);

  const [tableRef, tableSize] = useElementSize<HTMLElement>();
  const [handSlotRef, handSlotSize] = useElementSize<HTMLDivElement>();

  // Once the game is over and its last run has played out, every hidden card
  // is shown, for looking over what the opponent was holding.
  const revealAll = phase === "gameover" && !runBeatsShowing;
  const humanView = useMemo(
    () => (gameState ? (revealAll ? revealedView(gameState, humanSide) : view(gameState, humanSide)) : null),
    [gameState, humanSide, revealAll]
  );
  const actions = useMemo(() => (gameState ? legalActions(gameState, humanSide) : []), [gameState, humanSide]);
  const highlighted = useMemo(() => new Set(highlightedCardIds), [highlightedCardIds]);
  const legal = useMemo(() => legalCardIds(actions), [actions]);
  // Only ever computed for a card the human controls (explainCardUnavailable
  // returns null for anything on the other side's turn), so it can't leak
  // opponent-hidden information despite reading full GameState rather than
  // the human's own PlayerView.
  const noActionsReason = useMemo(
    () => (gameState && selectedCardId ? explainCardUnavailable(gameState, humanSide, selectedCardId) : null),
    [gameState, humanSide, selectedCardId]
  );
  const gameOver = phase === "gameover";
  useEffect(() => {
    if (!gameOver) setReviewingTable(false);
  }, [gameOver]);
  // The game is saved as it goes (lib/savedGame.ts), but ask before a reload or a closed tab takes you out of it.
  const playing = phase === "playing";
  useEffect(() => {
    if (!playing) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [playing]);
  // The table zooms into the attacked server while the run scene is up.
  useRunZoom(!gameOver && humanView?.run != null, humanView?.run?.attackedServer ?? null);

  if (!checkedSave) return null;
  if (phase === "home" || !gameState || !humanView) {
    return <HomeScreen />;
  }

  const isHumanTurn = decidingSide(gameState) === humanSide;
  const { showPrompt, showAccessPanel, showEncounter, sceneOpen, menuOpen, basicActions, canEndTurn } = tableModes({
    view: humanView,
    humanSide,
    humanDecides: isHumanTurn,
    gameOver,
    selectedCardId,
    actions,
  });
  const opponentSide: Side = humanSide === "corp" ? "runner" : "corp";
  const drawAction = basicActions.find((a) => a.type === "click-draw") ?? null;
  const creditAction = basicActions.find((a) => a.type === "click-credit") ?? null;
  const metrics = tableMetrics(tableSize.width, tableSize.height);
  const { compact } = metrics;
  // Room kept clear at the right for the controls column; a compact table puts the controls in a row of their own instead.
  const controlsReserve = compact ? 12 : metrics.controlsWidth + 24;
  // On a short window (a phone on its side) the tunnel needs the top band's height too.
  const runFromTop = sceneOpen && metrics.short;
  const opponentPilesInHalf = compact && opponentSide === "runner";

  // While a prompt asks you to choose cards (a discard, Sprint, Carnivore's
  // cost), the cards you can choose glow wherever they are, and clicking one
  // chooses it instead of opening its menu. A hand card is only picked
  // (issue #92): the prompt bar's button commits the picks, so clicking a
  // card to read it never loses it.
  const choosableIds = showPrompt ? promptCardIds(humanView) : new Set<InstanceId>();
  const choosing = choosableIds.size > 0;
  const pickable = showPrompt ? (handPickPrompt(humanView)?.cards ?? new Set<InstanceId>()) : new Set<InstanceId>();
  const pickedIds = new Set(showPrompt ? handPicks(humanView, picks) : []);
  const onTableCardClick = (id: InstanceId | null) => {
    if (id && choosableIds.has(id)) {
      if (pickable.has(id)) useGameStore.getState().toggleHandPick(id);
      else useGameStore.getState().requestAction({ type: "resolve-prompt", optionId: id });
      return;
    }
    selectCard(id);
  };
  const glowingIds = choosing ? choosableIds : legal;

  const zone = {
    view: humanView,
    selectedCardId,
    onSelectCard: onTableCardClick,
    highlightedCardIds: highlighted,
    legalCardIds: glowingIds,
  };
  const servers = (facing: "down" | "up") => (
    <ServerRow {...zone} actions={actions} facing={facing} drawAction={humanSide === "corp" ? drawAction : null} cardWidthCap={rigFit} onFit={onServerFit} />
  );
  const rig = (facing: "down" | "up") => <RigArea {...zone} facing={facing} cardWidthCap={serverFit} onFit={onRigFit} />;
  const ownReadout = <PlayerAvatar view={humanView} side={humanSide} size={metrics.readout} placement="bottom" creditAction={creditAction} />;
  const hand = (
    <div ref={handSlotRef} className="relative h-full min-w-0 flex-1">
      <HandFan
        view={humanView}
        cardIds={humanSide === "corp" ? humanView.corp.hq : humanView.runner.grip}
        selectedCardId={selectedCardId}
        onSelectCard={onTableCardClick}
        pickedCardIds={pickedIds}
        highlightedCardIds={highlighted}
        legalCardIds={glowingIds}
        tone={humanSide}
        cardWidth={metrics.handCardWidth}
        visibleHeight={metrics.bottomBandHeight}
        availableWidth={handSlotSize.width}
        raiseSelected={!compact}
      />
    </div>
  );

  // An Arena-style table filling the whole window, with no scrolling and no
  // side panels. Five rows:
  //   top band      opponent readout, their hand peeking in, menu
  //   opponent half the Corp's servers or the Runner's rig
  //   midline
  //   own half      your servers or rig
  //   bottom band   your readout and hand (running off the bottom edge)
  // The piles and turn controls sit in a column at bottom-right; the own half
  // and bottom band are padded on the right so nothing slides underneath it.
  // Each half picks its own card size to fit what's in it (see ServerRow/
  // RigArea); everything else is sized from the window by `tableMetrics`.
  //
  // A `compact` table (a phone held upright) has no room for the controls
  // column, so under the own half it has three rows instead of the bottom
  // band: the turn controls, the dock (your readout and Runner piles), and
  // your hand across the full width.
  //
  // Each row is placed by `row-start-*`, since the page order is the Tab
  // order rather than the rows': the top band, your hand, an open card menu,
  // the turn controls, a prompt, and then the table.
  //
  // `overflow-clip`, not `overflow-hidden`: the hand deliberately runs past
  // the bottom edge, and an `overflow: hidden` box is still a scroll
  // container that focus changes and scroll-into-view can scroll — which
  // happened after a run ended, shoving the whole table up by the hand's
  // hidden height with no way for the player to scroll it back.
  //
  // `grid-cols-[minmax(0,1fr)]`, not the implicit `auto` column: that one is
  // at least as wide as its widest row's content, and the server row's cards
  // are sized from the row's own width. A window narrowed after the cards had
  // grown kept the column (and the top band's buttons and the rightmost
  // servers) past its right edge.
  //
  // When the game ends the table stays: the last run's outcome plays out,
  // then the result comes up over it, and it can be put aside to look over
  // the final board and the history.
  return (
    <main
      ref={tableRef}
      data-run-table
      className="table-bg relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] overflow-clip"
      style={
        {
          ...tableCssVars(metrics),
          gridTemplateRows: compact
            ? `${metrics.topBandHeight}px minmax(0,1fr) auto minmax(0,1fr) auto ${metrics.dockHeight}px ${metrics.bottomBandHeight}px`
            : `${metrics.topBandHeight}px minmax(0,1fr) auto minmax(0,1fr) ${metrics.bottomBandHeight}px`,
        } as CSSProperties
      }
    >
      {/* Click-through except for its contents: the band spans the full width
          above the selected card's menu, and its empty middle used to swallow
          clicks on that menu's Close button. */}
      {/* On a short window a run takes this row too (`RunScene`'s `fromTop`), so the band steps aside. */}
      <div className={`pointer-events-none relative z-top-band row-start-1 flex items-start justify-between gap-3 px-3 pt-2 ${runFromTop ? "invisible" : ""}`}>
        {/* On a narrow window the readout gives way (`min-w-0`: its name truncates, then its tiles run under the buttons) and the buttons never do, so History and ⚙ stay on screen. */}
        <div className="pointer-events-auto min-w-0">
          <PlayerAvatar view={humanView} side={opponentSide} size={metrics.opponentReadout} placement="top" />
        </div>
        <div className="pointer-events-auto flex flex-shrink-0 items-start gap-3">
          {opponentSide === "runner" && !compact && <RunnerPiles view={humanView} compact />}
          <TableMenu
            caption={`You are ${titleCase(humanSide)} · ${titleCase(difficulty)} AI`}
            onGlossary={() => openGlossary(null)}
            showCardKey={showCardKey}
            onToggleCardKey={toggleCardKey}
            showTurnRecap={showTurnRecap}
            onToggleTurnRecap={() => setShowTurnRecap(!showTurnRecap)}
            aiSpeed={aiSpeed}
            onAiSpeed={setAiSpeed}
            onHowToPlay={openHowToPlay}
            showHints={showHints}
            onToggleHints={() => setShowHints(!showHints)}
            onHistory={() => setHistoryOpen(true)}
            onRewind={rewindOffered ? rewindToTurnStart : null}
            onQuit={goHome}
          />
        </div>
      </div>
      {/* A compact table's top band has no free middle, so the peek goes under the menu buttons. */}
      <div
        className={`pointer-events-none absolute z-hand-peek transition-opacity ${compact ? "right-3 top-11" : "left-1/2 top-0 -translate-x-1/2"} ${humanView.run ? "opacity-40" : ""} ${runFromTop ? "invisible" : ""}`}
      >
        <HandPeek view={humanView} side={opponentSide} />
      </div>

      {compact ? (
        <>
          <div className="relative z-bottom-band row-start-6 flex min-w-0 items-center justify-between gap-3 px-3">
            <div className="min-w-0">{ownReadout}</div>
            {humanSide === "runner" && (
              <div className="flex-shrink-0">
                <RunnerPiles view={humanView} drawAction={drawAction} compact />
              </div>
            )}
          </div>
          <div className="relative z-bottom-band row-start-7 min-h-0 px-3">{hand}</div>
        </>
      ) : (
        <div className="relative z-bottom-band row-start-5 flex min-h-0 items-end gap-3 pl-3" style={{ paddingRight: controlsReserve }}>
          <div className="mb-3 flex-shrink-0">{ownReadout}</div>
          {hand}
        </div>
      )}

      {/* A selected card's contextual menu floats over the whole table,
          pinned to the top of the viewport with a capped height so it never
          reaches down to the hand, where a selected card rises from. The dim
          backdrop is purely visual (`pointer-events-none`), so clicking a
          different card switches straight to its menu; only the panel itself
          is interactive. See ActionMenu's own comment for the placements that
          were tried and abandoned. The dim lifts while one of its buttons is
          previewing its target, so the reticle's card shows at full brightness.
          Right after the hand in the page, so Tab reaches it from a hand card. */}
      {menuOpen && selectedCardId && (
        <div
          className={`pointer-events-none fixed inset-0 z-card-menu flex items-start justify-center p-4 transition-colors ${previewingTarget ? "bg-transparent" : "bg-black/40"}`}
          style={{ paddingTop: metrics.menuTop }}
        >
          <div className="pointer-events-auto">
            <ActionMenu
              view={humanView}
              cardId={selectedCardId}
              actions={actionsForCard(actions, selectedCardId)}
              noActionsReason={noActionsReason}
              onClose={() => selectCard(null)}
            />
          </div>
        </div>
      )}

      {/* The column is as wide as its widest control, so it reaches up over the Corp's half on a short window; only the
          controls themselves take the pointer, or its empty corner left of the Runner's piles swallowed taps on a Run button (issue #14). */}
      <div
        className={
          compact
            ? "relative z-controls row-start-5 px-3 pb-1.5 pt-1 empty:hidden"
            : "pointer-events-none absolute bottom-3 right-3 z-controls flex flex-col items-end gap-3 [&>*]:pointer-events-auto"
        }
        style={compact ? undefined : { width: metrics.controlsWidth }}
      >
        {humanSide === "runner" && !compact && <RunnerPiles view={humanView} drawAction={drawAction} />}
        {!gameOver && (
          <TurnControls
            view={humanView}
            humanSide={humanSide}
            isHumanTurn={isHumanTurn}
            showPrompt={showPrompt}
            showEncounter={showEncounter}
            basicActions={basicActions}
            canEndTurn={canEndTurn}
            layout={compact ? "row" : "column"}
            small={metrics.short}
          />
        )}
      </div>

      {showAccessPanel && <AccessPanel view={humanView} actions={promptActions(actions)} />}
      {showPrompt && !showAccessPanel && <PromptBar view={humanView} actions={promptActions(actions)} />}
      {openPile && <PileViewer view={humanView} pile={openPile} zoomEdge="left" />}

      {/* Before the table, so Tab reaches the run's controls first; the table's halves are inert behind it. */}
      {sceneOpen && (
        <RunScene view={humanView} actions={showEncounter ? actions : []} reserveRight={compact ? 0 : controlsReserve} compact={compact} fromTop={runFromTop} />
      )}

      <section
        data-run-zoom
        inert={sceneOpen}
        className={`relative row-start-2 min-h-0 px-3 py-1 ${halfWash(opponentSide, "top")}`}
        style={opponentPilesInHalf ? { paddingRight: compactPilesWidth(metrics.pileWidth) + 24 } : undefined}
      >
        {humanSide === "runner" ? servers("down") : rig("down")}
        {/* A compact top band has no room for an opponent Runner's piles, so they sit at the top-right of their half. */}
        {opponentPilesInHalf && (
          <div className="absolute right-3 top-1">
            <RunnerPiles view={humanView} compact />
          </div>
        )}
      </section>

      <div data-run-zoom className="midline row-start-3 mx-8" aria-hidden />

      <section
        data-run-zoom
        inert={sceneOpen}
        className={`relative row-start-4 min-h-0 py-1 pl-3 ${halfWash(humanSide, "bottom")}`}
        style={{ paddingRight: controlsReserve }}
      >
        {humanSide === "runner" ? rig("up") : servers("up")}
      </section>

      <Toasts view={humanView} log={log} humanSide={humanSide} compact={compact} />
      <AiReveal view={humanView} opponentSide={opponentSide} />
      {!gameOver && <TurnBanner />}
      {!gameOver && <TurnRecap />}
      {!gameOver && (
        <FirstGameHint
          view={humanView}
          side={humanSide}
          yourMove={isHumanTurn}
          phone={metrics.compact || metrics.short}
          busy={menuOpen || humanView.run !== null || runResultUp}
        />
      )}
      <RunResult view={humanView} />
      <ScoreMoment />
      {/* Centered over the table, except while a card's menu holds the middle — then previews go to the edge, clear of it. */}
      <HoverZoom view={humanView} place={menuOpen && !compact ? "left" : "center"} stacked={compact} hiddenCardId={menuOpen ? selectedCardId : null} />

      <HistoryDrawer view={humanView} log={log} open={historyOpen} onClose={() => setHistoryOpen(false)} />
      <GlossaryDrawer open={glossary.open} entryId={glossary.entryId} openId={glossary.opens} onClose={closeGlossary} />
      <HowToPlay />
      <TargetReticle />

      {runConfirm && (
        <div className="fixed inset-0 z-dialog flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-w-sm flex-col gap-3 rounded-lg border border-accent bg-panel p-4 text-sm">
            <p>
              The Corp's rezzed ice on this server can deal <strong>{runConfirm.damage}</strong> damage that none of your icebreakers can break — more than the{" "}
              {runConfirm.gripSize} card{runConfirm.gripSize === 1 ? "" : "s"} in your grip. This run could flatline you.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="focus-ring rounded border border-line px-3 py-1 text-xs" onClick={cancelPendingRun}>
                Cancel
              </button>
              <button type="button" className="focus-ring rounded bg-accent px-3 py-1 text-xs font-semibold text-ink" onClick={confirmPendingRun}>
                Run anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {gameOver && !reviewingTable && !runBeatsShowing && <GameOverScreen state={gameState} log={log} onReview={() => setReviewingTable(true)} />}
      {gameOver && reviewingTable && (
        <button
          type="button"
          className="focus-ring fixed left-1/2 top-3 z-game-over -translate-x-1/2 rounded-full border border-accent bg-panel px-4 py-2 text-sm font-semibold text-accent shadow-lg hover:bg-accent/15"
          onClick={() => setReviewingTable(false)}
        >
          Game over · show the result
        </button>
      )}
    </main>
  );
}
