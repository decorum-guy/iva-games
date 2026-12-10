import { describe, expect, it } from 'vitest';
import { createTerritory, viewTerritory, territoryMaps, emptyStock } from '@iva-games/district/territorial';
import { bankTradeAvailable } from './territorialBankAvailable';

function fixture() {
  const state = createTerritory({ matchId: 'bank-entry', roomId: 'bank-entry', map: territoryMaps[0], preset: 'medium', seed: 'bank-entry', now: 1000,
    participants: ['a', 'b'].map((id, seatIndex) => ({ participantId: id, playerId: id, displayName: id, seatIndex, controller: { kind: 'human', playerId: id } })) });
  state.phase = 'play';
  const view = viewTerritory(state, 'a', 1000);
  view.legal.bank = { wood: 2, brick: 3, grain: 4, wool: 4, ore: 4 };
  view.you.hand = emptyStock();
  view.bank = emptyStock();
  return view;
}

describe('independent bank entry', () => {
  it('uses the actual resource rate and a different available resource', () => {
    const view = fixture();
    view.you.hand.wood = 2;
    view.bank.brick = 1;
    expect(bankTradeAvailable(view)).toBe(true);
    view.legal.bank.wood = 3;
    expect(bankTradeAvailable(view)).toBe(false);
    view.you.hand.wood = 3;
    expect(bankTradeAvailable(view)).toBe(true);
    view.legal.end = false;
    expect(bankTradeAvailable(view)).toBe(false);
  });

  it('stays disabled for empty bank, same-resource receipt, no legal rate or no funds', () => {
    const view = fixture();
    view.you.hand.wood = 4;
    expect(bankTradeAvailable(view)).toBe(false);
    view.bank.wood = 19;
    expect(bankTradeAvailable(view)).toBe(false);
    view.bank.brick = 1;
    view.legal.bank.wood = 0;
    expect(bankTradeAvailable(view)).toBe(false);
    view.legal.bank.wood = 4;
    view.you.hand.wood = 3;
    expect(bankTradeAvailable(view)).toBe(false);
  });
});
