// Bag items in battle (engine/bagItems.ts): a queued ITEM action runs the item's own on_bag_use rules on its target,
// takes the user's turn, resolves in the switch / item bracket before moves, and is reported for the inventory.
// PS has no bag items; the values are the games' (Gen 7+, Bulbapedia).
import { describe, it, expect, afterEach } from 'vitest';
import { resolveTurn, previewTurn } from '../TurnResolver';
import { ItemMechanics } from '../data/items';
import { bagItemPicksMove, bagItemRules } from '../bagItems';
const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = { Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40) };
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: structuredClone(moves), ...extra
});

const run = (item: string, user: Record<string, any> = {}, opts: { targetId?: string; bench?: any[]; foeMove?: string; itemMove?: string } = {}) => {
  const a = mon('a', 'player', { owner_id: 'brock', original_trainer: 'Brock', ...user });
  const f = mon('f', 'opponent');
  const all = [a, f, ...(opts.bench || [])];
  const session = {
    active_pokemon_ids: ['a', 'f'],
    queued_actions: {
      a: { pokemonId: 'a', type: 'ITEM', itemKey: item, ...(opts.targetId ? { targetId: opts.targetId } : {}), ...(opts.itemMove ? { itemMove: opts.itemMove } : {}) },
      f: { pokemonId: 'f', type: 'FIGHT', moveName: opts.foeMove || 'Splash', targetIds: [opts.foeMove ? 'a' : 'f'] }
    }
  };
  const res = resolveTurn([a, f], all, session, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, session, a, f, all, get, logs: res.logs as string[] };
};

describe('Bag items in battle (queued ITEM action; the item data decides the effect)', () => {
  it('official: Potion heals 20 HP, Super Potion 60, Max Potion to full, and each use is reported for the inventory', () => {
    const potion = run('potion', { current_hp: 22, max_hp: 60 });
    expect(potion.res.hpUpdates.a).toBe(42);
    expect(potion.res.bagItemsUsed).toEqual([{ trainerId: 'brock', itemKey: 'potion' }]);
    expect(potion.logs.join('\n')).toMatch(/Brock used potion on a/);
    expect(run('super-potion', { current_hp: 10, max_hp: 60 }).res.hpUpdates.a).toBe(60);
    expect(run('max-potion', { current_hp: 1, max_hp: 157 }).res.hpUpdates.a).toBe(157);
  });

  it('official: an item that changes nothing has no effect and is not used up (Potion at full HP, Antidote with no poison)', () => {
    const full = run('potion');
    expect(full.res.bagItemsUsed).toEqual([]);
    expect(full.logs.join('\n')).toMatch(/won't have any effect/);
    expect(run('antidote').res.bagItemsUsed).toEqual([]);
  });

  it('official: Antidote cures poison and bad poison, Full Heal every major status and confusion, Full Restore heals and cures', () => {
    const tox = run('antidote', { status_conditions: [{ type: 'Badly Poisoned' }] });
    expect(tox.res.statusUpdates.a).toEqual([]);
    const burn = run('antidote', { status_conditions: [{ type: 'Burned' }] });
    expect(burn.res.bagItemsUsed).toEqual([]);
    const heal = run('full-heal', { status_conditions: [{ type: 'Paralyzed' }, { type: 'Confused', is_volatile: true }] });
    expect(heal.res.statusUpdates.a).toEqual([]);
    const restore = run('full-restore', { current_hp: 5, status_conditions: [{ type: 'Burned' }] });
    expect([restore.res.hpUpdates.a, restore.res.statusUpdates.a]).toEqual([200, []]);
  });

  it('official: X Attack raises Attack 2 stages (Gen 7+); a benched Pokémon cannot take X items', () => {
    expect(run('x-attack').get('a').stat_stages.attack).toBe(2);
    const b = mon('b', 'player', { owner_id: 'brock' });
    expect(run('x-attack', {}, { targetId: 'b', bench: [b] }).res.bagItemsUsed).toEqual([]);
  });

  it('official: Revive brings a fainted benched Pokémon back at half HP (rounded down); it does nothing to a healthy one, and a Potion does nothing to a fainted one', () => {
    const b = mon('b', 'player', { owner_id: 'brock', current_hp: 0, max_hp: 61, status_conditions: [{ type: 'Burned' }] });
    const revive = run('revive', {}, { targetId: 'b', bench: [b] });
    expect(revive.res.hpUpdates.b).toBe(30);
    expect(revive.res.statusUpdates.b).toEqual([]);
    expect(revive.res.updatedCombatants!.some((c: any) => c.id === 'b')).toBe(true);
    // the page's own object is untouched (the engine works on a copy)
    expect(b.current_hp).toBe(0);
    expect(run('revive', { current_hp: 10 }).res.bagItemsUsed).toEqual([]);
    const b2 = mon('b', 'player', { current_hp: 0 });
    expect(run('potion', {}, { targetId: 'b', bench: [b2] }).res.bagItemsUsed).toEqual([]);
  });

  it('official: Ether restores 10 PP to a move, Elixir 10 to every move', () => {
    const moves = { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 0, max_pp: 35 },
      Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 30, max_pp: 40 } };
    const ether = run('ether', { moves_details: structuredClone(moves) });
    expect(ether.get('a').moves_details.Tackle.pp).toBe(10);
    const elixir = run('elixir', { moves_details: structuredClone(moves) });
    expect([elixir.get('a').moves_details.Tackle.pp, elixir.get('a').moves_details.Splash.pp]).toEqual([10, 40]);
  });

  it('official: Ether / Max Ether restore the move the trainer picked, not the first one that needs PP', () => {
    const moves = { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, pp: 0, max_pp: 35 },
      Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null, pp: 25, max_pp: 40 } };
    const ether = run('ether', { moves_details: structuredClone(moves) }, { itemMove: 'Splash' });
    expect([ether.get('a').moves_details.Tackle.pp, ether.get('a').moves_details.Splash.pp]).toEqual([0, 35]);
    expect(ether.logs.join('\n')).toMatch(/restored PP to Splash/);
    const max = run('max-ether', { moves_details: structuredClone(moves) }, { itemMove: 'splash' });
    expect([max.get('a').moves_details.Tackle.pp, max.get('a').moves_details.Splash.pp]).toEqual([0, 40]);
    // the picked move already has full PP: no effect, the item is kept
    const full = run('ether', { moves_details: { ...structuredClone(moves), Splash: { ...moves.Splash, pp: 40 } } }, { itemMove: 'Splash' });
    expect(full.res.bagItemsUsed).toEqual([]);
    expect(full.get('a').moves_details.Tackle.pp).toBe(0);
    expect([bagItemPicksMove('ether'), bagItemPicksMove('max-ether'), bagItemPicksMove('elixir'), bagItemPicksMove('potion')]).toEqual([true, true, false, false]);
  });

  it('the turn preview shows the picked move', () => {
    const a = mon('a', 'player', { owner_id: 'brock', moves_details: { Tackle: { name: 'Tackle', pp: 0, max_pp: 35 }, Splash: { name: 'Splash', pp: 5, max_pp: 40 } } });
    const f = mon('f', 'opponent');
    const session = { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'ITEM', itemKey: 'ether', targetId: 'a', itemMove: 'Splash' } } };
    const preview = previewTurn([a, f], [a, f], session, {});
    expect(preview.actions[0].resolutionText).toMatch(/ether on a: .*Splash/);
    expect(preview.actions[0].actionDetails.itemMove).toBe('Splash');
  });

  it('official: the item is used before moves, even by a slower Pokémon (switch / item bracket), and takes the turn', () => {
    // the foe is slower (speed 100 vs 150), so move the item user below it: the potion still comes first
    const r = run('potion', { current_hp: 50, base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 1 } }, { foeMove: 'Tackle' });
    expect(r.res.actions.map((x: any) => x.pokemonId)).toEqual(['a', 'f']);
    const potionAt = r.logs.findIndex(l => /used potion/.test(l));
    const tackleAt = r.logs.findIndex(l => /Tackle/i.test(l));
    expect(potionAt).toBeGreaterThanOrEqual(0);
    expect(potionAt).toBeLessThan(tackleAt);
  });

  it('the turn preview (a dry run) shows what the item did', () => {
    const a = mon('a', 'player', { owner_id: 'brock', current_hp: 22, max_hp: 60 });
    const f = mon('f', 'opponent');
    const session = { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'ITEM', itemKey: 'potion', targetId: 'a' } } };
    const preview = previewTurn([a, f], [a, f], session, {});
    expect(preview.actions[0].resolutionText).toMatch(/potion on a: .*restored 20 HP/);
    expect(a.current_hp).toBe(22);
  });

  describe('homebrew', () => {
    afterEach(() => { delete ItemMechanics['berry tonic']; delete ItemMechanics['pp drop']; });
    it('a campaign item whose Restore PP rule is "one move the trainer picks" gets the picker and restores the picked move', () => {
      ItemMechanics['pp drop'] = [{ event: { id: 'on_bag_use', parameters: {} }, conditions: [], actions: [
        { id: 'restore_pp', parameters: { target: 'self', amount: 3, chosen_move: true } }
      ] }];
      expect(bagItemPicksMove('pp-drop')).toBe(true);
      const moves = { Tackle: { name: 'Tackle', pp: 0, max_pp: 35 }, Splash: { name: 'Splash', pp: 10, max_pp: 40 } };
      const r = run('pp-drop', { moves_details: structuredClone(moves) }, { itemMove: 'Splash' });
      expect([r.get('a').moves_details.Tackle.pp, r.get('a').moves_details.Splash.pp]).toEqual([0, 13]);
      expect(r.res.bagItemsUsed).toEqual([{ trainerId: 'brock', itemKey: 'pp-drop' }]);
    });
    it('a campaign item with on_bag_use heal / cure rules works the same way (synced into ItemMechanics by name)', () => {
      ItemMechanics['berry tonic'] = [{ event: { id: 'on_bag_use', parameters: {} }, conditions: [], actions: [
        { id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Max HP', amount: '50' } },
        { id: 'cure_status', parameters: { target: 'self', status_name: 'burn' } }
      ] }];
      expect(bagItemRules('berry-tonic')).toHaveLength(1);
      const r = run('berry-tonic', { current_hp: 10, status_conditions: [{ type: 'Burned' }] });
      expect([r.res.hpUpdates.a, r.res.statusUpdates.a]).toEqual([110, []]);
      expect(r.res.bagItemsUsed).toEqual([{ trainerId: 'brock', itemKey: 'berry-tonic' }]);
    });
    it('a held-item-only entry (no on_bag_use rule) does nothing from the Bag', () => {
      expect(bagItemRules('leftovers')).toEqual([]);
      expect(run('leftovers', { current_hp: 10 }).res.bagItemsUsed).toEqual([]);
    });
  });
});
