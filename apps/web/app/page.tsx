"use client";

import { decidingSide, legalActions, view } from "@netrunner/engine";
import { useMemo, useState } from "react";
import { actionsForCard, globalActions, legalCardIds, promptActions } from "../lib/actionMatch";
import { useGameStore } from "../lib/store";
import { AccessPanel } from "../components/AccessPanel";
import { ActionMenu } from "../components/ActionMenu";
import { CorpHand, CorpRow, RunnerZones } from "../components/Board";
import { GameOverScreen } from "../components/GameOverScreen";
import { HandRow } from "../components/HandRow";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { HomeScreen } from "../components/HomeScreen";
import { PromptBar } from "../components/PromptBar";
import { RunPathOverlay } from "../components/RunPathOverlay";
import { RunStatusPanel } from "../components/RunStatusPanel";
import { CorpStatBlock, RunnerStatBlock } from "../components/StatRail";
import { Toasts } from "../components/Toasts";

export default function Page() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const phase = useGameStore((s) => s.phase);
  const gameState = useGameStore((s) => s.gameState);
  const humanSide = useGameStore((s) => s.humanSide);
  const difficulty = useGameStore((s) => s.difficulty);
  const seed = useGameStore((s) => s.seed);
  const log = useGameStore((s) => s.log);
  const selectedCardId = useGameStore((s) => s.selectedCardId);
  const selectCard = useGameStore((s) => s.selectCard);
  const runConfirm = useGameStore((s) => s.runConfirm);
  const confirmPendingRun = useGameStore((s) => s.confirmPendingRun);
  const cancelPendingRun = useGameStore((s) => s.cancelPendingRun);
  const rewindToTurnStart = useGameStore((s) => s.rewindToTurnStart);
  const goHome = useGameStore((s) => s.goHome);
  const pendingAiSteps = useGameStore((s) => s.pendingAiSteps);
  const highlightedCardIds = useGameStore((s) => s.highlightedCardIds);
  const currentStepLabel = useGameStore((s) => s.currentStepLabel);
  const skipAiPlayback = useGameStore((s) => s.skipAiPlayback);

  const humanView = useMemo(() => (gameState ? view(gameState, humanSide) : null), [gameState, humanSide]);
  const actions = useMemo(() => (gameState ? legalActions(gameState, humanSide) : []), [gameState, humanSide]);
  const highlighted = useMemo(() => new Set(highlightedCardIds), [highlightedCardIds]);
  const legal = useMemo(() => legalCardIds(actions), [actions]);

  if (phase === "home" || !gameState || !humanView) {
    return <HomeScreen />;
  }

  if (phase === "gameover") {
    return <GameOverScreen state={gameState} seedNote={`seed=${seed} you=${humanSide} vs ai=${difficulty}`} />;
  }

  const isHumanTurn = decidingSide(gameState) === humanSide;
  const showPrompt = humanView.pendingPrompt !== null && humanView.pendingPrompt.player === humanSide;
  const showAccessPanel = showPrompt && humanView.pendingPrompt?.kind === "access-trash-decision";
  const showEncounter = humanView.run !== null && isHumanTurn && !showPrompt;
  const basicActions = !showPrompt && !showEncounter ? globalActions(actions) : [];
  const canEndTurn = !showPrompt && !showEncounter && actions.some((a) => a.type === "click-credit");
  const sideTone: "corp" | "runner" = humanSide === "runner" ? "runner" : "corp";
  const humanClicksRemaining = humanSide === "corp" ? humanView.corp.clicks : humanView.runner.clicks;

  // The opponent's zone is always at the top, sticky, with its stat block
  // bundled together with its hand (unchanged — that's the part that
  // should stay pinned in view no matter how much you scroll). The human's
  // own zone is always at the bottom, but its stat/identity panel sits
  // right below the shared "choose an action" area rather than at the very
  // bottom of the screen below the whole hand/rig — moved there on request
  // after it read as buried under the hand. It's a plain (non-sticky) block
  // in that position: sticky only makes sense pinned to a true edge of the
  // scroll container, and this panel no longer is one.
  const topStickyClass = (tone: "corp" | "runner") => {
    const wash = tone === "corp" ? "bg-gradient-to-b from-corp-red/15 to-transparent" : "bg-gradient-to-t from-runner-blue/15 to-transparent";
    return `sticky top-0 z-10 flex flex-col gap-3 bg-ink pb-1 ${wash}`;
  };
  const ownStatWashClass = (tone: "corp" | "runner") => {
    const wash = tone === "corp" ? "bg-gradient-to-b from-corp-red/15 to-transparent" : "bg-gradient-to-t from-runner-blue/15 to-transparent";
    return `flex flex-col gap-3 bg-ink ${wash}`;
  };

  const corpZone = (edge: "top" | "bottom") => {
    const statBlock = (
      <CorpStatBlock
        corp={humanView.corp}
        rdCount={humanView.corp.rd.length}
        hqCount={humanView.corp.hq.length}
        identityCard={humanView.cards[humanView.corp.identity] ?? null}
      />
    );
    const row = (
      <CorpRow
        view={humanView}
        actions={actions}
        selectedCardId={selectedCardId}
        onSelectCard={selectCard}
        highlightedCardIds={highlighted}
        legalCardIds={legal}
      />
    );
    if (edge === "top") {
      // The opponent's HQ — stays a plain, smaller face-down row (CorpHand), not the big fanned/buttoned treatment below, since there's nothing to act on there.
      return (
        <>
          <div className={topStickyClass("corp")}>
            {statBlock}
            <div className={`transition-opacity ${humanView.run ? "opacity-40" : "opacity-100"}`}>
              <CorpHand view={humanView} selectedCardId={selectedCardId} onSelectCard={selectCard} highlightedCardIds={highlighted} legalCardIds={legal} />
            </div>
          </div>
          {row}
        </>
      );
    }
    return (
      <>
        <div className={ownStatWashClass("corp")}>{statBlock}</div>
        {row}
        <HandRow
          view={humanView}
          cardIds={humanView.corp.hq}
          selectedCardId={selectedCardId}
          onSelectCard={selectCard}
          highlightedCardIds={highlighted}
          legalCardIds={legal}
          tone="corp"
          basicActions={basicActions}
          canEndTurn={canEndTurn}
          clicksRemaining={humanClicksRemaining}
        />
      </>
    );
  };

  const runnerZone = (edge: "top" | "bottom") => {
    const statBlock = (
      <RunnerStatBlock
        runner={humanView.runner}
        stackCount={humanView.runner.stack.length}
        gripCount={humanView.runner.grip.length}
        identityCard={humanView.cards[humanView.runner.identity] ?? null}
      />
    );
    const rig = (
      <RunnerZones
        view={humanView}
        selectedCardId={selectedCardId}
        onSelectCard={selectCard}
        highlightedCardIds={highlighted}
        legalCardIds={legal}
        ownHand={humanSide === "runner"}
      />
    );
    if (edge === "top") {
      return (
        <>
          <div className={topStickyClass("runner")} data-run-anchor="runner">
            {statBlock}
          </div>
          {rig}
        </>
      );
    }
    return (
      <>
        <div className={ownStatWashClass("runner")} data-run-anchor="runner">
          {statBlock}
        </div>
        {rig}
        <HandRow
          view={humanView}
          cardIds={humanView.runner.grip}
          selectedCardId={selectedCardId}
          onSelectCard={selectCard}
          highlightedCardIds={highlighted}
          legalCardIds={legal}
          tone="runner"
          basicActions={basicActions}
          canEndTurn={canEndTurn}
          clicksRemaining={humanClicksRemaining}
        />
      </>
    );
  };

  const middleContent = (
    <>
      {isHumanTurn && !showPrompt && !showEncounter && (basicActions.length > 0 || canEndTurn) && (
        <div className="flex flex-col items-center gap-1 text-center">
          <span className={`text-sm font-semibold uppercase tracking-wide ${sideTone === "runner" ? "text-runner-blue" : "text-corp-red"}`}>
            Choose an action
          </span>
          <span className="text-[11px] text-[#7a8296]">Select a card, server, or use your clicks.</span>
        </div>
      )}

      {!isHumanTurn && !showPrompt && pendingAiSteps.length > 0 && (
        <button
          type="button"
          className="focus-ring flex items-center justify-between gap-3 rounded border border-accent/60 bg-panel p-3 text-left text-sm hover:border-accent"
          onClick={skipAiPlayback}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="h-2 w-2 flex-shrink-0 animate-pulse rounded-full bg-accent" aria-hidden />
            <span className="flex-shrink-0 font-semibold text-accent">{humanSide === "corp" ? "Runner" : "Corp"}:</span>
            <span key={currentStepLabel} className="label-enter truncate text-[#e7e9ee]">
              {currentStepLabel ?? "thinking…"}
            </span>
          </span>
          <span className="flex-shrink-0 text-xs text-accent">Skip ▸</span>
        </button>
      )}

      {!isHumanTurn && !showPrompt && pendingAiSteps.length === 0 && (
        <div className="rounded border border-line bg-panel p-2 text-xs text-[#9aa3b8]">Waiting for the AI…</div>
      )}
    </>
  );

  return (
    <main className="network-bg mx-auto flex h-dvh max-w-[1400px] flex-col gap-3 overflow-hidden p-3">
      <header className="flex flex-shrink-0 items-center justify-between">
        <div className="flex items-baseline gap-2">
          <h1 className="text-lg font-bold tracking-wide text-runner-blue">
            NETRUNNER <span className="text-[#7a8296]">vs AI</span>
          </h1>
          <span className="text-xs text-[#9aa3b8]">
            you are <span className="text-accent capitalize">{humanSide}</span> ({difficulty} AI)
          </span>
        </div>
        <div className="flex gap-2">
          <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-xs hover:border-accent" onClick={() => setHistoryOpen(true)}>
            History
          </button>
          <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-xs hover:border-accent" onClick={rewindToTurnStart}>
            Rewind to start of turn
          </button>
          <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-xs hover:border-accent" onClick={goHome}>
            Quit to home
          </button>
        </div>
      </header>

      <RunPathOverlay attackedServer={humanView.run?.attackedServer ?? null} />
      <Toasts view={humanView} log={log} humanSide={humanSide} />

      {/* The right column only exists while a run needs it (`RunStatusPanel`)
          — the "Recent" log list that used to occupy it permanently is gone
          (opponent actions now surface as toasts, top-right; full history is
          still one History-button click away), so there's nothing left to
          show there the rest of the time. Collapsing the column when idle
          lets the board use the full width instead of reserving 260px for
          an empty panel. */}
      <div className={`grid min-h-0 flex-1 gap-3 ${showEncounter ? "grid-cols-[1fr_260px]" : "grid-cols-1"}`}>
        <div data-board-scroll className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          {humanSide === "corp" ? (
            <>
              {runnerZone("top")}
              {middleContent}
              {corpZone("bottom")}
            </>
          ) : (
            <>
              {corpZone("top")}
              {middleContent}
              {runnerZone("bottom")}
            </>
          )}
        </div>

        {showEncounter && (
          <div className="min-h-0">
            <RunStatusPanel view={humanView} actions={actions} selectedCardId={showPrompt ? null : selectedCardId} onSelectCard={selectCard} />
          </div>
        )}
      </div>

      <HistoryDrawer view={humanView} log={log} open={historyOpen} onClose={() => setHistoryOpen(false)} />

      {/* A selected card's contextual menu floats over the whole board —
          genuinely on top, not squeezed into the shared middle gap (that
          approach couldn't win: capping its height enough to never reach
          the hand below made card text/actions require an awkward internal
          scroll, and even then a low-sitting hand still collided with it).
          Pinned to the TOP of the viewport rather than vertically centered:
          the hand row lives at the bottom of the screen, and a selected
          card there rises well above its resting position (HandFan's hover/
          select transform), so a vertically-centered popup could still
          reach down far enough to overlap that raised card's own art —
          exactly the failure a center-anchored version had. Anchoring to
          the top plus a conservative max-height guarantees clearance
          regardless of viewport size or how high a card rises. The dim
          backdrop is purely visual (`pointer-events-none`) so it doesn't
          block clicking a different card to switch straight to its menu —
          only the panel itself (`pointer-events-auto`) is interactive. */}
      {!showPrompt && !showEncounter && selectedCardId && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-start justify-center bg-black/40 p-4 pt-10">
          <div className="pointer-events-auto">
            <ActionMenu view={humanView} cardId={selectedCardId} actions={actionsForCard(actions, selectedCardId)} onClose={() => selectCard(null)} />
          </div>
        </div>
      )}

      {showAccessPanel && <AccessPanel view={humanView} actions={promptActions(actions)} />}
      {showPrompt && !showAccessPanel && <PromptBar view={humanView} actions={promptActions(actions)} />}

      {runConfirm && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-w-sm flex-col gap-3 rounded-lg border border-accent bg-panel p-4 text-sm">
            <p>
              The Corp's rezzed ice on this server deals at least <strong>{runConfirm.damage}</strong> damage — at or above your
              current grip size. This run could flatline you.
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
    </main>
  );
}
