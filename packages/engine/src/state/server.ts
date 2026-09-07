import type { InstanceId, RemoteId, ServerId } from "./ids.js";

/**
 * Ice ordering convention (spec §5.1): `ice[0]` is always the INNERMOST piece
 * of ice (closest to the root/server), and a run approaches the OUTERMOST
 * piece first, i.e. `ice[ice.length - 1]`. This is the single convention for
 * ice order across the whole engine — never store it the other way around.
 */
export interface Server {
  kind: "hq" | "rd" | "archives" | "remote";
  remoteId: RemoteId | null;
  ice: InstanceId[];
  root: InstanceId[];
}

export function newCentralServer(kind: "hq" | "rd" | "archives"): Server {
  return { kind, remoteId: null, ice: [], root: [] };
}

export function newRemoteServer(remoteId: RemoteId): Server {
  return { kind: "remote", remoteId, ice: [], root: [] };
}

export function outermostIce(server: Server): InstanceId | undefined {
  return server.ice[server.ice.length - 1];
}

export function centralServerIds(): readonly ServerId[] {
  return ["hq", "rd", "archives"];
}
