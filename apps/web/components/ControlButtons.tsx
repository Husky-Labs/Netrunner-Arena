"use client";

import type { Side } from "@netrunner/engine";
import type { ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";

const SMALL_BUTTON_TONES = {
  plain: "border-line text-fg hover:border-accent",
  danger: "border-corp-red/60 font-semibold text-corp-red hover:bg-corp-red/15",
  accent: "border-accent font-semibold text-accent hover:bg-accent/15",
  arming: "cursor-default border-line font-semibold text-accent/50",
};

/** The buttons `TurnControls` and `RunScene`'s run controls are made of. They size to their content; a column that wants them full width stretches them. `danger` is for Jack out, `accent` for confirming End Turn, `arming` for that confirm in the moment before it takes a click (pair it with `ariaDisabled`). */
export function SmallButton({
  children,
  onClick,
  tone = "plain",
  ariaDisabled,
  ...passThrough
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: keyof typeof SMALL_BUTTON_TONES;
  ariaDisabled?: boolean;
} & PassThrough) {
  return (
    <button
      type="button"
      aria-disabled={ariaDisabled || undefined}
      className={`focus-ring rounded border bg-ink/85 px-3 py-1.5 text-xs backdrop-blur-sm transition-colors ${SMALL_BUTTON_TONES[tone]}`}
      onClick={onClick}
      {...passThrough}
    >
      {children}
    </button>
  );
}

/**
 * Passed through to the button: hover and focus handlers, so `ActionMenu` can mark the card an action lands on,
 * the state of a list the button opens, and a tooltip's props (`WithTip`).
 */
type PassThrough = Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | "onMouseEnter"
  | "onMouseLeave"
  | "onFocus"
  | "onBlur"
  | "onPointerEnter"
  | "onPointerLeave"
  | "onPointerDown"
  | "onPointerMove"
  | "onPointerUp"
  | "onPointerCancel"
  | "onContextMenu"
  | "onKeyDown"
  | "aria-expanded"
  | "aria-controls"
  | "aria-describedby"
> & { ref?: Ref<HTMLButtonElement> };

const BIG_BUTTON_TONES: Record<Side | "accent", string> = {
  accent: "border-accent bg-accent/20 text-accent shadow-[0_0_18px_rgba(255,200,87,0.35)] hover:bg-accent/30",
  corp: "border-corp-red bg-corp-red/15 text-corp-red shadow-[0_0_18px_rgba(255,59,56,0.35)] hover:bg-corp-red/25",
  runner: "border-runner-blue bg-runner-blue/15 text-runner-blue shadow-[0_0_18px_rgba(0,209,255,0.35)] hover:bg-runner-blue/25",
};

/** The obvious next thing: a basic action, Continue, a card's own action. `tone` is the acting side's color, or the accent yellow for a card's own action. `small` is for a row of them on a phone. */
export function BigButton({
  tone,
  title,
  detail,
  ariaLabel,
  onClick,
  small = false,
  className = "",
  ...passThrough
}: {
  tone: Side | "accent";
  small?: boolean;
  title: string;
  detail?: string | undefined;
  ariaLabel?: string | undefined;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
} & PassThrough) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className={`focus-ring flex flex-col items-center rounded-full border-2 font-bold uppercase backdrop-blur-sm transition-colors ${small ? "px-3 py-1.5 tracking-wide" : "px-4 py-2.5 tracking-wider"} ${BIG_BUTTON_TONES[tone]} ${className}`}
      {...passThrough}
    >
      <span className={`text-balance leading-tight ${small ? "text-xs" : "text-sm"}`}>{title}</span>
      {detail && <span className="mt-1 text-[9px] font-normal normal-case leading-none tracking-normal opacity-80">{detail}</span>}
    </button>
  );
}

/** One of several equal choices, full width and smaller than `BigButton`, in its accent tone. Title and detail share a row so the column stays short. */
export function ChoiceButton({
  title,
  detail,
  ariaLabel,
  onClick,
  ...passThrough
}: {
  title: string;
  detail?: string | undefined;
  ariaLabel?: string | undefined;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
} & PassThrough) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      className="focus-ring flex w-full flex-shrink-0 items-baseline justify-between gap-3 rounded-md border border-accent bg-accent/15 px-3 py-1.5 text-left text-accent transition-colors hover:bg-accent/30"
      {...passThrough}
    >
      <span className="text-xs font-bold uppercase tracking-wider">{title}</span>
      {detail && <span className="text-right text-[11px] opacity-80">{detail}</span>}
    </button>
  );
}
