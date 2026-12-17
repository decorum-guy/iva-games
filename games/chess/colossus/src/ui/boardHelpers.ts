import { shadowThreats, bossCells, squareName, UNIT_NAMES, BOSSES } from '../core';
import type { GameState, Language, ResponsePreview, LossMap } from '../core';
import { lossReason, lossText } from './Damage';
import { copy } from './i18n';

export interface BoardProps {
  state: GameState;
  lang: Language;
  selected: string | null;
  targets: number[];
  attackTargets: number[];
  onSquare: (square: number) => void;
  preview: ResponsePreview | null;
  losses?: LossMap;
  lessonBadges?: boolean;
  reducedMotion?: boolean;
  theme?: 'ivory' | 'jade' | 'bronze';
  disabled?: boolean;
  guideSquares?: number[];
  selectedTargets?: number[];
}

export type BoardMarker = 'move' | 'target' | 'attack' | 'selected' | 'guide';
/** Action cues sit above models; the boss forecast remains a separate striped layer. */
export function boardMarker(p: BoardProps, square: number): BoardMarker | null {
  if (p.selectedTargets?.includes(square) || p.state.units.some(unit => unit.square === square && unit.id === p.selected)) return 'selected';
  if (p.attackTargets.includes(square)) return 'attack';
  if (p.targets.includes(square)) return p.state.units.some(unit => unit.square === square) || bossCells(p.state.boss).includes(square) ? 'target' : 'move';
  return p.guideSquares?.includes(square) ? 'guide' : null;
}

export function shadowSources(state: GameState, target: number): number[] {
  return (state.shadowPawns ?? []).filter(square => shadowThreats(square).includes(target));
}

// A shadow arrow has its own symbol. Add boss hatching only for a separate, overlapping attack.
export function bossThreatAt(p: BoardProps, square: number): boolean {
  if (p.losses ? !p.losses[square] : !p.preview?.threatenedCells.includes(square)) return false;
  return !shadowSources(p.state, square).length || p.state.fire.includes(square)
    || p.state.intent.steps.some((step, index) => index !== p.state.intent.cancelledStep && step.damage > 0 && step.cells.includes(square));
}

export function squareLabel(p: BoardProps, square: number) {
  const unit = p.state.units.find(x => x.square === square);
  const boss = bossCells(p.state.boss).includes(square);
  const labels = [squareName(square)];
  if (unit) {
    labels.push(`${UNIT_NAMES[unit.type][p.lang]} ${unit.hp}/${unit.maxHp} HP`);
    if (p.state.coop) labels.push(`${p.lang === 'ru' ? 'Командир' : 'Commander'} ${unit.owner}`);
    if (unit.activated) labels.push(copy[p.lang].spent);
    if (unit.shield) labels.push(`${p.lang === 'ru' ? 'Щит' : 'Shield'} ${unit.shield}`);
    if (unit.burn) labels.push(p.lang === 'ru' ? `Ожог на ${unit.burn} отв.` : `Burn for ${unit.burn} responses`);
    if (unit.invulnerable) labels.push(p.lang === 'ru' ? 'Неуязвимость' : 'Invulnerability');
  }
  const loss = p.losses?.[square];
  if (loss) {
    if (!loss.captured) labels.push((p.lang === 'ru' ? 'Прогноз урона ' : 'Forecast damage ') + lossText(loss));
    if (loss.captured || loss.protected || loss.absorbed || loss.max !== loss.hpLost.max || loss.hits.some(h => h.length > 1)) {
      labels.push(lossReason(loss, p.lang));
    }
  }
  if (p.state.shadowPawns?.includes(square)) {
    const targets = shadowThreats(square).map(squareName).join(p.lang === 'ru' ? ' или ' : ' or ');
    labels.push(p.lang === 'ru' ? 'Теневая пешка. При ответе угрожает ' + targets : 'Shadow pawn. Threatens ' + targets + ' at the next response');
  }
  const sources = shadowSources(p.state, square);
  if (sources.length) labels.push((p.lang === 'ru' ? 'Угроза теневой пешки с ' : 'Shadow threat from ') + sources.map(squareName).join(', '));
  if (boss) labels.push(`${BOSSES[p.state.boss.id].name[p.lang]} ${p.state.boss.hp} HP, ${p.lang === 'ru' ? 'броня' : 'armor'} ${p.state.boss.armor}`);
  if (p.targets.includes(square)) labels.push(copy[p.lang].chooseSquare);
  if (p.attackTargets.includes(square)) labels.push(p.lang === 'ru' ? 'Можно атаковать' : 'Attack available');
  if (bossThreatAt(p, square)) labels.push(p.lang === 'ru' ? 'Под ударом босса' : 'Boss threat');
  if (p.state.fire.includes(square)) labels.push(p.lang === 'ru' ? 'Огонь' : 'Fire');
  return labels.join(', ');
}

export function nextBoardSquare(square: number, key: string, control = false): number | null {
  const file = square % 8, rank = Math.floor(square / 8);
  if (key === 'ArrowLeft') return file > 0 ? square - 1 : square;
  if (key === 'ArrowRight') return file < 7 ? square + 1 : square;
  if (key === 'ArrowUp') return rank < 7 ? square + 8 : square;
  if (key === 'ArrowDown') return rank > 0 ? square - 8 : square;
  if (key === 'Home') return control ? 0 : rank * 8;
  if (key === 'End') return control ? 63 : rank * 8 + 7;
  return null;
}
