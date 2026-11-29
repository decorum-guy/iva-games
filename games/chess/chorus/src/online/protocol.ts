import type { Action, Side, State } from "../core";
export const PROTOCOL_VERSION = "chorus-online-v1";
export interface Snapshot {
  roomId: string;
  side: Side;
  revision: number;
  state: State;
  players: { white: { name: string } | null; black: { name: string } | null };
  status: "waiting" | "playing" | "finished" | "abandoned";
  legalActions?: Action[];
}
export interface Session {
  roomId: string;
  token: string;
  side: Side;
}
export type Joined = Snapshot & { token: string };
