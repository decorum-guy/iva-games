import type { Action, Color, State } from "../core";
export interface RoomSnapshot {
  roomId: string;
  token?: string;
  side: Color;
  revision: number;
  state: State;
  players: { white: { name: string }; black: { name: string } | null };
  status: "waiting" | "playing" | "finished";
  legalActions?: Action[];
}
export interface RoomSession {
  roomId: string;
  token: string;
  side: Color;
}
