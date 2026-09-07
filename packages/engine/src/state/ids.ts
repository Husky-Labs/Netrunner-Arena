export type InstanceId = string & { readonly __brand: "InstanceId" };

/**
 * Instance ids are allocated from a counter carried *inside* GameState
 * (`nextInstanceSeq`), not a module-level mutable variable — the engine must
 * stay pure and deterministic (spec §3.4): two `newGame` calls with the same
 * seed, in the same process or different ones, must allocate identical ids.
 */
export function allocateInstanceId(seq: number): { id: InstanceId; nextSeq: number } {
  return { id: `i${seq}` as InstanceId, nextSeq: seq + 1 };
}

export type RemoteId = `remote-${number}`;
export type ServerId = "hq" | "rd" | "archives" | RemoteId;

export function isRemoteId(id: ServerId): id is RemoteId {
  return id.startsWith("remote-");
}
