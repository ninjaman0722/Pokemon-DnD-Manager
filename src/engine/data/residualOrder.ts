/**
 * End-of-turn order, from PS data/*.ts onResidualOrder / onResidualSubOrder (sim/battle.ts fieldEvent('Residual')):
 * every end-of-turn effect of every Pokémon is sorted together by order, then speed, then sub-order, rather than
 * one Pokémon at a time. Keys: `ability:<id>`, `item:<id>`, `status:<PS id>` (ids without spaces or dashes).
 * A rule's own `residual_order` / `residual_sub` event parameters win (that's how homebrew effects pick a slot);
 * anything without an order runs last, as in PS (an effect with no order sorts after every numbered one).
 */
export const RESIDUAL_ORDER: Record<string, [number, number?]> = {
  // order 1: the weather (PS onFieldResidualOrder 1 runs eachEvent('Weather'): weather damage and onWeather abilities)
  'weather:any': [1],
  'ability:raindish': [1], 'ability:dryskin': [1], 'ability:icebody': [1], 'ability:solarpower': [1],
  'status:futuremove': [3],
  'status:wish': [4],
  'terrain:grassyterrain': [5, 2],
  'ability:healer': [5, 3], 'ability:hydration': [5, 3], 'ability:shedskin': [5, 3],
  'item:leftovers': [5, 4], 'item:blacksludge': [5, 4],
  'status:aquaring': [6],
  'status:ingrain': [7],
  'status:leechseed': [8],
  'status:psn': [9], 'status:tox': [9],
  'status:brn': [10],
  'status:nightmare': [11],
  'status:curse': [12],
  'status:partiallytrapped': [13], 'status:saltcure': [13],
  'status:octolock': [14], 'status:syrupbomb': [14],
  'status:taunt': [15],
  'status:encore': [16],
  'status:disable': [17],
  'status:magnetrise': [18],
  'status:telekinesis': [19],
  'status:healblock': [20],
  'status:embargo': [21],
  'status:throatchop': [22],
  'status:yawn': [23],
  'status:perishsong': [24],
  'status:roost': [25],
  // order 26: side conditions end (PS onSideResidualOrder 26, sub-orders)
  'side:reflect': [26, 1], 'side:lightscreen': [26, 2], 'side:safeguard': [26, 3], 'side:mist': [26, 4],
  'side:tailwind': [26, 5], 'side:luckychant': [26, 6], 'side:waterpledge': [26, 7], 'side:firepledge': [26, 8],
  'side:grasspledge': [26, 9], 'side:auroraveil': [26, 10],
  // order 27: rooms (Trick Room sub 1, Gravity 2, Magic Room 6...) and terrains (sub 7) count down
  'field:room': [27, 1],
  'field:terrain': [27, 7],
  'status:uproar': [28, 1],
  'ability:baddreams': [28, 2], 'ability:cudchew': [28, 2], 'ability:harvest': [28, 2], 'ability:moody': [28, 2],
  'ability:pickup': [28, 2], 'ability:slowstart': [28, 2], 'ability:speedboost': [28, 2],
  'item:flameorb': [28, 3], 'item:toxicorb': [28, 3], 'item:stickybarb': [28, 3],
  'item:ejectpack': [29], 'item:mirrorherb': [29], 'item:whiteherb': [29],
  'ability:hungerswitch': [29], 'ability:opportunist': [29], 'ability:powerconstruct': [29], 'ability:schooling': [29],
  'ability:shieldsdown': [29], 'ability:zenmode': [29]
};

const key = (kind: string, id: unknown) => `${kind}:${String(id ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** [order, subOrder] for an effect; a rule's residual_order / residual_sub parameters override the table. */
export function residualOrderOf(kind: string, id: unknown, rule?: any): [number, number] {
  const p = rule?.event?.parameters || {};
  if (p.residual_order !== undefined && p.residual_order !== '') return [Number(p.residual_order), Number(p.residual_sub) || 0];
  const known = RESIDUAL_ORDER[key(kind, id)];
  return known ? [known[0], known[1] ?? 0] : [Number.MAX_SAFE_INTEGER, 0];
}
