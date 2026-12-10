import { RESOURCES } from '@iva-games/district/territorial';
import type { TerritoryView } from '@iva-games/district/territorial';

export function bankTradeAvailable(view: Pick<TerritoryView, 'legal' | 'you' | 'bank' | 'outcome'>): boolean {
  if (view.outcome || !view.legal.end) return false;
  return RESOURCES.some(give => {
    const rate = view.legal.bank[give];
    return Number.isFinite(rate) && rate > 0 && view.you.hand[give] >= rate &&
      RESOURCES.some(receive => receive !== give && view.bank[receive] > 0);
  });
}
