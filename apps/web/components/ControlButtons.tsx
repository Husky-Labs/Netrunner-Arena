"use client";

import type { Side } from "@netrunner/engine";
import type { ReactNode } from "react";

/** The buttons `TurnControls` and `EncounterStage`'s run controls are made of. They size to their content; a column that wants them full width stretches them. */
export function SmallButton({ children, onClick, danger = false }: { children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`focus-ring rounded border bg-ink/85 px-3 py-1.5 text-xs backdrop-blur-sm ${
        danger ? "border-corp-red/60 font-semibold text-corp-red hover:bg-corp-red/15" : "border-line text-[#e7e9ee] hover:border-accent"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function BigButton({
  side,
  title,
  detail,
  ariaLabel,
  onClick,
  warning = false,
  className = "",
}: {
  side: Side;
  title: string;
  detail?: string | undefined;
  ariaLabel?: string | undefined;
  onClick: () => void;
  warning?: boolean;
  className?: string;
}) {
  const tone = warning
    ? "border-accent bg-accent/20 text-accent shadow-[0_0_18px_rgba(255,200,87,0.35)] hover:bg-accent/30"
    : side === "corp"
      ? "border-corp-red bg-corp-red/15 text-corp-red shadow-[0_0_18px_rgba(255,59,56,0.35)] hover:bg-corp-red/25"
      : "border-runner-blue bg-runner-blue/15 text-runner-blue shadow-[0_0_18px_rgba(0,209,255,0.35)] hover:bg-runner-blue/25";
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`focus-ring flex flex-col items-center rounded-full border-2 px-4 py-2.5 font-bold uppercase tracking-wider backdrop-blur-sm transition-colors ${tone} ${className}`}
    >
      <span className="text-sm leading-none">{title}</span>
      {detail && <span className="mt-1 text-[9px] font-normal normal-case leading-none tracking-normal opacity-80">{detail}</span>}
    </button>
  );
}
