// A campaign's custom move as the battle loads it (fetchMoveData): kept apart from moves.ts so the end-to-end
// homebrew tests can load a Firestore-shaped move doc without Firestore.
/** The campaign's custom move with this id (its custom_moves doc id), as moves_details data. */
export function customMoveData(customMoves: any[], id: string) {
  // stored references are ids (campaign data_version 5): match exactly
  const customMove = customMoves.find((m: any) => m.id === id);
  if (!customMove) return undefined;
  // Homebrew moves keep their own mechanics. Moves saved before the flags field existed keep the old
  // behaviour: Protect blocks them and physical ones make contact.
  const legacyFlags = ['protect', ...(String(customMove.category).toLowerCase() === 'physical' ? ['contact'] : [])];
  return {
    id: customMove.id,
    name: customMove.name,
    custom: true,
    type: customMove.type,
    category: customMove.category,
    power: customMove.power ?? customMove.base_power,
    accuracy: customMove.accuracy,
    pp: customMove.pp,
    max_pp: customMove.pp,
    priority: customMove.priority || 0,
    flags: customMove.flags ?? legacyFlags,
    effect_text: customMove.effect_text ?? customMove.description,
    target: customMove.target || 'selected-pokemon',
    // The PS move fields Move editor sets (critRatio, willCrit, stallingMove, breaksProtect)
    critRatio: customMove.critRatio,
    willCrit: customMove.willCrit,
    stallingMove: customMove.stallingMove,
    breaksProtect: customMove.breaksProtect,
    // A status move that still checks type immunity (PS ignoreImmunity: false)
    ...(customMove.checksTypeImmunity ? { ignoreImmunity: false } : {}),
    triggers: customMove.triggers || []
  };
}
