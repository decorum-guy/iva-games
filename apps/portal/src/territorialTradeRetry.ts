import type { TerritoryAction, TerritoryView } from '@iva-games/district/territorial';

type Command = { actionId: string; expectedRevision: number; payload: TerritoryAction & { phaseId: string } };

/** Refresh an unchanged offer after a proven stale rejection. */
export function retryTradeCommand(before: TerritoryView, command: Command, next: TerritoryView): Command | null {
  const action = command.payload;
  const counter = action.type === 'offer' ? action.parentId : undefined;
  if (action.type !== 'accept' && action.type !== 'decline' && action.type !== 'cancel' && !counter) return null;
  if (before.matchId !== next.matchId || action.phaseId !== next.phaseId || before.you.participantId !== next.you.participantId ||
      next.outcome || !next.legal.trade || next.phase !== 'play' || next.serverNow >= (next.deadlineAt ?? Infinity)) return null;
  const offerId = 'offerId' in action ? action.offerId : counter;
  const original = before.offers.find(o => o.id === offerId);
  if (!original) return null;
  const sameTerms = (o: typeof original) => o.groupId === original.groupId && o.authorId === original.authorId &&
    Object.keys(original.give).every(k => o.give[k as keyof typeof o.give] === original.give[k as keyof typeof o.give] &&
      o.receive[k as keyof typeof o.receive] === original.receive[k as keyof typeof o.receive]);
  if (original.targetId === next.you.participantId && action.type !== 'cancel') {
    const live = next.offers.find(o => o.id === original.id && o.targetId === original.targetId && sameTerms(o));
    if (!live || live.agreedAt !== original.agreedAt || live.declinedAt !== original.declinedAt ||
        (next.serverNow >= (live.responseDeadlineAt ?? Infinity) && !(counter && live.agreedAt !== undefined)) ||
        (action.type === 'accept' && !live.canAccept)) return null;
    return { ...command, expectedRevision: next.revision };
  }
  if (!original.groupId || original.authorId !== next.you.participantId || (action.type !== 'accept' && action.type !== 'cancel')) return null;
  const offer = action.type === 'accept'
    ? next.offers.find(o => o.id === original.id && o.targetId === original.targetId && o.agreedAt === original.agreedAt && o.agreedAt !== undefined && o.canAccept === true && sameTerms(o))
    : next.offers.find(o => sameTerms(o));
  if (!offer) return null;
  return { ...command, expectedRevision: next.revision, payload: { ...action, offerId: offer.id } };
}
