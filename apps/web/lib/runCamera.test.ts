import type { InstanceId } from "@netrunner/engine";
import { describe, expect, it } from "vitest";
import { approachOrder, cameraPosition, cameraStop, gateCardWidth, gatePose, trackState } from "./runCamera";
import { CARD_ASPECT } from "./tableLayout";

const ids = (...names: string[]) => names as InstanceId[];

describe("approachOrder", () => {
  it("puts the outermost ice first, since Server.ice is innermost-first", () => {
    expect(approachOrder(ids("inner", "middle", "outer"))).toEqual(ids("outer", "middle", "inner"));
  });

  it("leaves the server's own list alone", () => {
    const ice = ids("inner", "outer");
    approachOrder(ice);
    expect(ice).toEqual(ids("inner", "outer"));
  });
});

describe("cameraPosition", () => {
  // Three ice: approachIndex 2 is the outermost, 0 the innermost.
  it("stands at the ice being approached or encountered", () => {
    expect(cameraPosition({ phase: "approach-ice", approachIndex: 2 }, 3)).toBe(0);
    expect(cameraPosition({ phase: "encounter-ice", approachIndex: 2 }, 3)).toBe(0);
    expect(cameraPosition({ phase: "encounter-ice", approachIndex: 0 }, 3)).toBe(2);
  });

  it("is halfway past the ice just passed during Movement", () => {
    expect(cameraPosition({ phase: "movement", approachIndex: 2 }, 3)).toBe(0.5);
    expect(cameraPosition({ phase: "movement", approachIndex: 0 }, 3)).toBe(2.5);
  });

  it("is at the server once no ice is left", () => {
    expect(cameraPosition({ phase: "approach-server", approachIndex: -1 }, 3)).toBe(3);
    expect(cameraPosition({ phase: "success", approachIndex: -1 }, 3)).toBe(3);
    expect(cameraPosition({ phase: "movement", approachIndex: -1 }, 0)).toBe(0);
  });

  it("stays at the ice that ended the run", () => {
    expect(cameraPosition({ phase: "run-ends", approachIndex: 1 }, 3)).toBe(1);
  });
});

describe("cameraStop", () => {
  const servers = { "remote-1": { ice: ["inner", "outer"] } };
  const at = (phase: "approach-ice" | "encounter-ice" | "movement", approachIndex: number) => ({
    run: { attackedServer: "remote-1" as const, phase, approachIndex },
    corp: { servers },
  });

  it("changes when the camera moves, and not when only the step does", () => {
    expect(cameraStop(at("approach-ice", 1))).toBe(cameraStop(at("encounter-ice", 1)));
    expect(cameraStop(at("movement", 1))).not.toBe(cameraStop(at("encounter-ice", 1)));
  });

  it("is null with no run", () => {
    expect(cameraStop({ run: null, corp: { servers } })).toBeNull();
  });
});

describe("trackState", () => {
  it("marks stops behind, at and ahead of the camera", () => {
    expect([0, 1, 2, 3].map((i) => trackState(i, 1))).toEqual(["passed", "current", "ahead", "ahead"]);
  });

  it("counts the ice just passed as passed during Movement, with nothing current", () => {
    expect([0, 1, 2, 3].map((i) => trackState(i, 1.5))).toEqual(["passed", "passed", "ahead", "ahead"]);
  });
});

describe("gatePose", () => {
  it("stands the gate being faced flat, full size and fully lit", () => {
    expect(gatePose(0)).toEqual({ x: 0, y: -0, z: -0, rotateX: 0, scale: 1, opacity: 1, brightness: 1 });
  });

  it("pushes each gate further ahead back and dims it", () => {
    const [near, far] = [gatePose(1), gatePose(2)];
    expect(far.z).toBeLessThan(near.z);
    expect(far.opacity).toBeLessThan(near.opacity);
    expect(far.brightness).toBeLessThan(near.brightness);
    expect(gatePose(10).opacity).toBeGreaterThan(0);
  });

  it("drops a passed gate out of sight by the time the camera is halfway to the next", () => {
    expect(gatePose(-0.25).opacity).toBeCloseTo(0.5);
    expect(gatePose(-0.5).opacity).toBe(0);
    expect(gatePose(-3).opacity).toBe(0);
  });
});

describe("gateCardWidth", () => {
  it("fits most of the tunnel's height on a wide window", () => {
    const w = gateCardWidth({ width: 1400, height: 500 });
    expect(w * CARD_ASPECT).toBeLessThanOrEqual(500 * 0.62 + 1);
    expect(w).toBeGreaterThan(200);
  });

  it("takes at most a third of a narrow tunnel's width", () => {
    expect(gateCardWidth({ width: 450, height: 700 })).toBeLessThanOrEqual(450 * 0.32 + 1);
  });

  it("stays between its smallest and largest sizes", () => {
    expect(gateCardWidth({ width: 100, height: 100 })).toBe(96);
    expect(gateCardWidth({ width: 4000, height: 2000 })).toBe(300);
  });
});
