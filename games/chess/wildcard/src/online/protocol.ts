import type { PlayerView, Side } from "../core";
export const ONLINE_PROTOCOL = "wildcard-online-v1" as const;
export interface RoomSnapshot {
  roomId: string;
  token?: string;
  side: Side;
  revision: number;
  state: PlayerView;
  players: { white: { name: string }; black: { name: string } | null };
  status: "waiting" | "playing" | "finished";
}
export interface RoomCredentials {
  roomId: string;
  token: string;
  side: Side;
}
