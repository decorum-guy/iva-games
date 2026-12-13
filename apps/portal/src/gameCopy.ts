import { registration } from '@iva-games/game-registry';
import type { Game, Language } from './types';

export function gameTitle(game: Game, lang: Language) {
  return registration(game.gameId)?.title[lang] ?? game.title;
}
export function gameDescription(gameId: string, lang: Language) {
  return registration(gameId)?.description[lang] ?? '';
}

// Discovery is not an entitlement. The server still verifies every room action.
// Older links and invited players need the limits even without a catalogue card.
export function gameForLink(games: Game[], gameId: string): Game | undefined {
  const present = games.find(game => game.gameId === gameId);
  if (present) return present;
  const entry = registration(gameId);
  if (entry?.catalogueVisibility !== 'hidden' || !entry.platform || gameId === 'platform-lab') return;
  return {
    gameId, title: entry.title.ru, collectionId: entry.collectionId,
    minPlayers: entry.minPlayers, maxPlayers: entry.maxPlayers,
    ...entry.platform, status: 'available',
  };
}
