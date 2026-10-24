// End-to-end homebrew harness: runs the PRODUCTION chain the DM battle page runs, so a test sees what the table sees.
//
//   Firestore-shaped campaign docs (what saveCustom writes: the doc id is the entry's `id`, kept on rename)
//     -> startHomebrewSync (the code useHomebrewSync runs) fills the engine registries
//     -> custom moves load through customMoveData (fetchMoveData's homebrew branch) into moves_details
//     -> buildCombatants (custom abilities = the campaign's custom_abilities docs, as useCustomAbilities loads them)
//     -> resolveTurn
//
// Never inject `custom_held_item`, `custom_ability` or slug registry keys by hand here: production never does, and
// tests that did hid GAPS A1/A2. Give Pokémon what the UI stores: ids (held_item_id, ability_id, moveset).
import { registryKey } from '../../data/registry';
import { startHomebrewSync, type HomebrewDocChange, type EnvNames } from '../../../hooks/homebrewSync';
import { customMoveData } from '../../../utils/pokeApi/customMoves';
import { withShowdownData } from '../../psMoves';
import { buildCombatants, getTargetOptions } from '../../battleSetup';
import { resolveTurn } from '../../TurnResolver';
import { rememberLabels } from '../../../utils/slug';

export type HomebrewKind = 'abilities' | 'items' | 'moves' | 'types' | 'conditions' | 'environments' | 'hazards' | 'skills' | 'side_conditions';

/**
 * The doc `saveCustom` writes (firebase/db.ts): doc id = the entry's `id`. Production gives a new entry 'hb-<auto id>';
 * a fixture without an id gets its name's registry key, so tests can reference it by that id.
 */
export const savedDoc = (data: Record<string, any>) => ({ ...data, id: data.id || registryKey(data.name) });

/**
 * A campaign whose homebrew is live in the registries, exactly as while the DM battle page is open.
 * `save` / `remove` push Firestore-style doc changes to the running listeners; `close` is leaving the page.
 */
export function openCampaign(docs: Partial<Record<HomebrewKind, Record<string, any>[]>> = {}) {
  const store = new Map<string, Map<string, any>>();
  const listeners = new Map<string, Set<(changes: HomebrewDocChange[]) => void>>();
  const coll = (kind: string) => `custom_${kind}`;
  const docsOf = (sub: string) => store.get(sub) ?? store.set(sub, new Map()).get(sub)!;
  const asChange = (type: HomebrewDocChange['type'], doc: any): HomebrewDocChange => ({ type, doc: { id: doc.id, data: () => doc } });
  const emit = (sub: string, change: HomebrewDocChange) => listeners.get(sub)?.forEach(l => l([change]));

  for (const [kind, list] of Object.entries(docs)) for (const d of list || []) { const doc = savedDoc(d); docsOf(coll(kind)).set(doc.id, doc); }

  let envNames: EnvNames = { weather: [], terrain: [], room: [] };
  const stop = startHomebrewSync((sub, onChanges) => {
    const set = listeners.get(sub) ?? listeners.set(sub, new Set()).get(sub)!;
    set.add(onChanges);
    onChanges([...docsOf(sub).values()].map(d => asChange('added', d))); // Firestore's first snapshot
    return () => set.delete(onChanges);
  }, (names) => { envNames = names; });

  return {
    /** saveCustom: a new id is a new doc; the same id modifies it (a rename keeps the doc) */
    save(kind: HomebrewKind, data: Record<string, any>) {
      const doc = savedDoc(data);
      const type = docsOf(coll(kind)).has(doc.id) ? 'modified' : 'added';
      docsOf(coll(kind)).set(doc.id, doc);
      emit(coll(kind), asChange(type, doc));
    },
    /** deleteCustom by doc id */
    remove(kind: HomebrewKind, id: string) {
      const doc = docsOf(coll(kind)).get(id);
      if (!doc) throw new Error(`no ${kind} doc ${id}`);
      docsOf(coll(kind)).delete(id);
      emit(coll(kind), asChange('removed', doc));
    },
    docs: (kind: HomebrewKind) => [...docsOf(coll(kind)).values()],
    envNames: () => envNames,
    /** leaving the battle page (the hook's cleanup) */
    close: stop,
  };
}
export type Campaign = ReturnType<typeof openCampaign>;

/** An official move as fetchMoveData returns it (PokéAPI fields, then Showdown's data laid over). */
export const officialMove = (name: string, type: string, category: string, power: number | null, accuracy: number | null = 100, extra: Record<string, any> = {}) =>
  withShowdownData({ id: name.toLowerCase().replace(/\s+/g, '-'), name: name.toLowerCase(), type, category, power, accuracy, pp: 10, max_pp: 10, priority: 0, target: 'selected-pokemon', ...extra });

const STATS = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
/** A stored pokemon_instances doc (L50, base 100: every stat 120, 200 HP unless given). */
export const instance = (id: string, owner_id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, species_id: id, owner_id, level: 50, types: ['normal'], ability_id: 'none', held_item_id: null,
  current_hp: 200, max_hp: 200, base_stats: { ...STATS }, stat_stages: {}, status_conditions: [], moveset: ['splash'],
  turns_on_field: 1, ...extra
});

export interface BattleInput {
  player: any[];
  opponent: any[];
  /** ids on the field; default: the first of each side */
  active?: string[];
  /** queued actions by Pokémon id: a move name (targets the first active foe) or a full queued action */
  actions?: Record<string, string | Record<string, any>>;
  field_effects?: Record<string, any>;
  /** official moves by moveset name (officialMove) */
  official?: Record<string, any>;
  trainers?: any[];
  overrides?: Record<string, any>;
  session?: Record<string, any>;
}

/** One turn through buildCombatants -> resolveTurn, with the campaign's homebrew live. */
export function runBattle(campaign: Campaign, input: BattleInput) {
  const all = [...input.player, ...input.opponent];
  const active = input.active ?? [input.player[0]?.id, input.opponent[0]?.id].filter(Boolean);
  const customMoves = campaign.docs('moves');
  rememberLabels(customMoves); // fetchMoveData reads them through getCustomList, which records their names
  const official = { splash: officialMove('Splash', 'normal', 'status', null, null, { target: 'user' }), ...input.official };
  const movesDetails: Record<string, any> = {};
  for (const name of new Set(all.flatMap(p => p.moveset || []))) {
    const data = customMoveData(customMoves, name) ?? official[name] ?? official[name.toLowerCase()];
    if (data) movesDetails[name] = data;
  }
  const session: Record<string, any> = {
    campaign_id: 'camp', playerTeamIds: input.player.map(p => p.id), opponentTeamIds: input.opponent.map(p => p.id),
    active_pokemon_ids: active, field_effects: input.field_effects ?? {}, ...input.session
  };
  const combatants = buildCombatants(session, all, input.trainers ?? [], campaign.docs('abilities'), movesDetails);
  const onField = combatants.filter(c => active.includes(c.id));
  // A move name is queued the way the battle page queues it: getTargetOptions on the move's target (spread moves
  // start with every target selected; a single-target move takes the first foe, else the first candidate)
  const targetsOf = (id: string, moveName: string) => {
    const user = onField.find(c => c.id === id)!;
    const opts = getTargetOptions(user.moves_details?.[moveName]?.target || 'selected-pokemon', user, onField);
    if (opts.selfOrField) return [id];
    if (opts.initialSelected.length) return opts.initialSelected;
    const foe = opts.potentialIds.find(t => onField.find(c => c.id === t)?.side !== user.side);
    return [foe ?? opts.potentialIds[0] ?? id];
  };
  const queued: Record<string, any> = {};
  for (const id of active) {
    const a = input.actions?.[id] ?? 'splash';
    queued[id] = typeof a === 'string'
      ? { pokemonId: id, type: 'FIGHT', moveName: a, targetIds: targetsOf(id, a) }
      : { pokemonId: id, ...a };
  }
  session.queued_actions = queued;
  const res = resolveTurn(onField, combatants, session, input.overrides ?? {});
  const after = (id: string) => (res.updatedCombatants || []).find((c: any) => c.id === id);
  return { ...res, combatants, after, hp: (id: string) => after(id)?.current_hp ?? combatants.find(c => c.id === id)?.current_hp };
}
