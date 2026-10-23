// The campaign blacklist is one map per entry kind (`blacklist.moves.metronome`, `blacklist.items.metronome`): an
// official move and item can share an id, and each kind's ban is its own (campaign data_version 5). The other policy
// maps (spawnRarities, itemEconomics, moveRestraints, biomeOverrides) already name a single kind each.
export type BanKind = 'pokemon' | 'items' | 'moves' | 'abilities';
export const BAN_KINDS: BanKind[] = ['pokemon', 'items', 'moves', 'abilities'];
export type BanRule = { teamBlocked: boolean; wildBlocked: boolean };
export type Blacklist = Partial<Record<BanKind, Record<string, BanRule>>>;

const NONE: BanRule = { teamBlocked: false, wildBlocked: false };

/** The ban on one entry (no ban when there is none). */
export const banOf = (blacklist: unknown, kind: BanKind, id: string): BanRule => {
  const rule = (blacklist as Blacklist | undefined)?.[kind]?.[id];
  return { teamBlocked: !!rule?.teamBlocked, wildBlocked: !!rule?.wildBlocked };
};

/** Every ban, with its kind (the moderation list). */
export const bansIn = (blacklist: unknown): { kind: BanKind; id: string; rule: BanRule }[] =>
  BAN_KINDS.flatMap(kind => Object.entries((blacklist as Blacklist | undefined)?.[kind] || {}).map(([id, rule]) => ({ kind, id, rule: { ...NONE, ...rule } })));
