import { registration } from "@iva-games/game-registry";
import { request } from "./api";
import type { Language, Room } from "./types";

// Only invoked by an explicit button or keyboard action, never on a URL visit.
export async function createPartyRoom(gameId: string, language: Language) {
  const game = registration(gameId);
  if (!game) throw new Error("Missing game registration");
  const result = await request<{ room: Room; url?: string }>("/rooms", {
    gameId, guestLink:true,
    capacity: Math.min(game.maxPlayers, Math.max(4, game.minPlayers)),
    title: game.title[language],
  });
  return result;
}
