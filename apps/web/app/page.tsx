"use client";

import { decidingSide, legalActions, view } from "@netrunner/engine";
import { useMemo, useState } from "react";
import { globalActions, legalCardIds, promptActions } from "../lib/actionMatch";
import { useGameStore } from "../lib/store";
import { AccessPanel } from "../components/AccessPanel";
import { CorpHand, CorpRow, RunnerZones } from "../components/Board";
import { ContextPanel } from "../components/ContextPanel";
import { GameOverScreen } from "../components/GameOverScreen";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { HomeScreen } from "../components/HomeScreen";
import { PromptBar } from "../components/PromptBar";
import { RunPathOverlay } from "../components/RunPathOverlay";
import { describeAction } from "../lib/labels";
import { CorpStatBlock, RunnerStatBlock } from "../components/StatRail";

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

  // You are always at the bottom of the screen, the opponent always at the
  // top — matching every other digital card game — regardless of which
  // side you're playing this game. The stat rail nearest the shared middle
  // area stays `sticky` to that edge either way.
  const stickyWrapperClass = (edge: "top" | "bottom") =>
    `sticky z-10 flex flex-col gap-3 bg-ink ${edge === "top" ? "top-0 pb-1" : "bottom-0 pt-1"}`;

  const corpZone = (edge: "top" | "bottom") => {
    const statAndHand = (
      <div className={stickyWrapperClass(edge)}>
        <CorpStatBlock
          corp={humanView.corp}
          rdCount={humanView.corp.rd.length}
          hqCount={humanView.corp.hq.length}
          identityCard={humanView.cards[humanView.corp.identity] ?? null}
        />
        {/* HQ isn't relevant while a run is in progress — stay visible for context, stop competing for attention (brief: "Run mode"). Stats above stay fully readable, per "Resource counters... must always remain readable." */}
        <div className={`transition-opacity ${humanView.run ? "opacity-40" : "opacity-100"}`}>
          <CorpHand view={humanView} selectedCardId={selectedCardId} onSelectCard={selectCard} highlightedCardIds={highlighted} legalCardIds={legal} />
        </div>
      </div>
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
    return edge === "top" ? (
      <>
        {statAndHand}
        {row}
      </>
    ) : (
      <>
        {row}
        {statAndHand}
      </>
    );
  };

  const runnerZone = (edge: "top" | "bottom") => {
    const stat = (
      <div className={stickyWrapperClass(edge)} data-run-anchor="runner">
        <RunnerStatBlock runner={humanView.runner} stackCount={humanView.runner.stack.length} gripCount={humanView.runner.grip.length} />
      </div>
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
    return edge === "top" ? (
      <>
        {stat}
        {rig}
      </>
    ) : (
      <>
        {rig}
        {stat}
      </>
    );
  };

  const canEndTurn = !showPrompt && !showEncounter && actions.some((a) => a.type === "click-credit");

  const middleContent = (
    <>
      {!showEncounter && (basicActions.length > 0 || canEndTurn) && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-line bg-panel p-2">
          {basicActions.map((action, i) => (
            <button
              key={i}
              type="button"
              className="focus-ring rounded border border-line bg-ink px-2 py-1 text-xs hover:border-accent"
              onClick={() => useGameStore.getState().requestAction(action)}
            >
              {describeAction(humanView, action)}
            </button>
          ))}
          {canEndTurn && (
            <button
              type="button"
              className="focus-ring ml-auto rounded bg-accent px-3 py-1.5 text-xs font-semibold text-ink hover:bg-accent/90"
              onClick={() => useGameStore.getState().endTurn()}
            >
              End Turn
            </button>
          )}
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
    <main className="mx-auto flex h-dvh max-w-[1400px] flex-col gap-3 overflow-hidden p-3">
      <header className="flex flex-shrink-0 items-center justify-between">
        <h1 className="text-sm font-semibold text-[#9aa3b8]">
          Netrunner vs. AI — you are <span className="text-accent capitalize">{humanSide}</span> ({difficulty} AI)
        </h1>
        <div className="flex gap-2">
          <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-xs hover:border-accent" onClick={rewindToTurnStart}>
            Rewind to start of turn
          </button>
          <button type="button" className="focus-ring rounded border border-line px-2 py-1 text-xs hover:border-accent" onClick={goHome}>
            Quit to home
          </button>
        </div>
      </header>

      <RunPathOverlay attackedServer={humanView.run?.attackedServer ?? null} />

      <div className="grid min-h-0 flex-1 grid-cols-[1fr_260px] gap-3">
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

        <div className="min-h-0">
          <ContextPanel
            view={humanView}
            actions={actions}
            selectedCardId={showPrompt ? null : selectedCardId}
            onSelectCard={selectCard}
            log={log}
            showEncounter={showEncounter}
            onOpenHistory={() => setHistoryOpen(true)}
          />
        </div>
      </div>

      <HistoryDrawer view={humanView} log={log} open={historyOpen} onClose={() => setHistoryOpen(false)} />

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
