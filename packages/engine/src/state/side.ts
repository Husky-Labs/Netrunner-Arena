export type Side = "corp" | "runner";

export function otherSide(side: Side): Side {
  return side === "corp" ? "runner" : "corp";
}
