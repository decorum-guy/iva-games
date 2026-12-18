export const atelierIds = ['moon-heist','dragon-by-the-yard','catapult-cats'] as const;
export type AtelierId = typeof atelierIds[number];
export function isAtelier(id?:string): id is AtelierId { return atelierIds.some(k=>k===id); }
