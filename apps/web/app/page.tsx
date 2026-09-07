"use client";

import { decidingSide, legalActions, view } from "@netrunner/engine";
import { useMemo } from "react";
import { actionsForCard, globalActions, promptActions } from "../lib/actionMatch";
import { useGameStore } from "../lib/store";
import { ActionMenu } from "../components/ActionMenu";
import { CorpHand, CorpRow, RunnerZones } from "../components/Board";
import { EncounterPanel } from "../components/EncounterPanel";
import { GameOverScreen } from "../components/GameOverScreen";
import { HomeScreen } from "../components/HomeScreen";
import { LogPanel } from "../components/LogPanel";
import { PromptBar } from "../components/PromptBar";
import { describeAction } from "../lib/labels";
import { CorpStatBlock, RunnerStatBlock } from "../components/StatRail";

export default function Page() {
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

  const humanView = useMemo(() => (gameState ? view(gameState, humanSide) : null), [gameState, humanSide]);
  const actions = useMemo(() => (gameState ? legalActions(gameState, humanSide) : []), [gameState, humanSide]);

  if (phase === "home" || !gameState || !humanView) {
    return <HomeScreen />;
  }

  if (phase === "gameover") {
    return <GameOverScreen state={gameState} seedNote={`seed=${seed} you=${humanSide} vs ai=${difficulty}`} />;
  }

  const isHumanTurn = decidingSide(gameState) === humanSide;
  const showPrompt = humanView.pendingPrompt !== null && humanView.pendingPrompt.player === humanSide;
  const showEncounter = humanView.run !== null && isHumanTurn && !showPrompt;
  const basicActions = !showPrompt && !showEncounter ? globalActions(actions) : [];
  const selectedActions = selectedCardId ? actionsForCard(actions, selectedCardId) : [];

  return (
    <main className="mx-auto flex min-h-screen max-w-[1400px] flex-col gap-3 p-3">
      <header className="flex items-center justify-between">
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

      <CorpStatBlock corp={humanView.corp} rdCount={humanView.corp.rd.length} hqCount={humanView.corp.hq.length} />
      <CorpHand view={humanView} selectedCardId={selectedCardId} onSelectCard={selectCard} />

      <CorpRow view={humanView} actions={actions} selectedCardId={selectedCardId} onSelectCard={selectCard} />

      <div className="grid flex-1 grid-cols-[1fr_260px] gap-3">
        <div className="flex flex-col gap-3">
          {showEncounter && <EncounterPanel view={humanView} globalActions={globalActions(actions)} />}

          {!showEncounter && basicActions.length > 0 && (
            <div className="flex flex-wrap gap-2 rounded border border-line bg-panel p-2">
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
            </div>
          )}

          {!isHumanTurn && !showPrompt && (
            <div className="rounded border border-line bg-panel p-2 text-xs text-[#9aa3b8]">Waiting for the AI…</div>
          )}

          <RunnerZones view={humanView} selectedCardId={selectedCardId} onSelectCard={selectCard} />
        </div>

        <div className="min-h-[200px]">
          <LogPanel view={humanView} log={log} />
        </div>
      </div>

      <RunnerStatBlock runner={humanView.runner} stackCount={humanView.runner.stack.length} gripCount={humanView.runner.grip.length} />

      {selectedCardId && !showPrompt && (
        <ActionMenu view={humanView} cardId={selectedCardId} actions={selectedActions} onClose={() => selectCard(null)} />
      )}

      {showPrompt && <PromptBar view={humanView} actions={promptActions(actions)} />}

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
