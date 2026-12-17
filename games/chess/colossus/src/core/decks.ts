import { CARDS, CARD_LIST } from './data';
import type { CardId, Difficulty } from './types';

export const DECK_LIMITS = {
  initiate: { size: 16, points: 34 },
  knight: { size: 14, points: 30 },
  veteran: { size: 12, points: 27 },
  abyss: { size: 10, points: 24 },
};
export const MIN_DECK = 7;
export const cardPoints = (id: CardId) => ({ common: 1, rare: 2, epic: 3, legendary: 4 })[CARDS[id].rarity];
export const deckPoints = (deck: CardId[]) => deck.reduce((total, id) => total + cardPoints(id), 0);
export const PRESETS = {
  balanced: ['Универсальная', 'Balanced'],
  royal: ['Королевская гвардия', 'Royal Guard'],
  assault: ['Натиск', 'Assault'],
  fortress: ['Несокрушимые', 'Unbroken'],
  tactics: ['Тактик', 'Tactician'],
};
export type Preset = keyof typeof PRESETS;
const priorities: Record<Preset, CardId[]> = {
  balanced: [
    'bandage',
    'stone-skin',
    'sharp-edge',
    'hospital',
    'king-flight',
    'formation',
    'counterorder',
    'focus',
    'marble-vow',
    'armor-tip',
    'minor-vow',
    'king-aegis',
    'hunt-mark',
    'reposition',
    'king-renewal',
    'swap',
  ],
  royal: [
    'king-flight',
    'king-relay',
    'king-renewal',
    'king-aegis',
    'formation',
    'marble-vow',
    'hospital',
    'bandage',
    'stone-skin',
    'focus',
    'minor-vow',
    'sharp-edge',
    'counterorder',
    'armor-tip',
    'reposition',
    'hunt-mark',
  ],
  assault: [
    'sharp-edge',
    'armor-tip',
    'shell-break',
    'hunt-mark',
    'focus',
    'wedge',
    'disrupt',
    'king-flight',
    'counterorder',
    'reposition',
    'hospital',
    'minor-vow',
    'stone-skin',
    'bandage',
    'king-aegis',
    'swap',
  ],
  fortress: [
    'hospital',
    'formation',
    'stone-skin',
    'marble-vow',
    'bandage',
    'minor-vow',
    'king-renewal',
    'focus',
    'king-aegis',
    'counterorder',
    'king-flight',
    'reposition',
    'sharp-edge',
    'armor-tip',
    'king-relay',
    'swap',
  ],
  tactics: [
    'swap',
    'reposition',
    'counterorder',
    'king-relay',
    'king-flight',
    'disrupt',
    'wedge',
    'focus',
    'hunt-mark',
    'hospital',
    'armor-tip',
    'formation',
    'minor-vow',
    'sharp-edge',
    'stone-skin',
    'bandage',
  ],
};
export function fitDeck(order: CardId[], difficulty: Difficulty) {
  const { size, points } = DECK_LIMITS[difficulty];
  const cards: CardId[] = [];
  for (const id of order) {
    if (cards.length < size && !cards.includes(id) && deckPoints(cards) + cardPoints(id) <= points) cards.push(id);
  }
  return cards;
}
export function presetDeck(preset: Preset, difficulty: Difficulty) {
  return fitDeck([...priorities[preset], ...CARD_LIST.map((c) => c.id)], difficulty);
}
