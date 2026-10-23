// Delete warns, dangling references are visible and inert (IDS_PLAN phase 4, GAPS C2).
import { describe, it, expect, afterEach } from 'vitest';
import { findReferences, deleteMessage } from '../../utils/references';
import { displayName, rememberLabels } from '../../utils/slug';
import { openCampaign, instance, runBattle, type Campaign } from './helpers/homebrewE2E';

let campaign: Campaign | undefined;
afterEach(() => { campaign?.close(); campaign = undefined; });

describe('used by: what refers to a homebrew entry before it is deleted', () => {
  const sources = {
    custom: {
      pokemon: [{ id: 'hb-sp1', name: 'Voltmouse', abilities: ['hb-ab1', 'static'], learnset: { levelUp: [{ name: 'hb-mv1', level: 5 }] } }],
      moves: [{ id: 'hb-mv1', name: 'Zap Lash', triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { status_name: 'hb-st1' } }] }] }],
      abilities: [{ id: 'hb-ab1', name: 'Fraying', triggers: [] }],
      conditions: [{ id: 'hb-st1', name: 'Bleeding', triggers: [] }],
    },
    pokemon: [{ id: 'p1', nickname: 'Sparky', ability_id: 'hb-ab1', status_conditions: [{ type: 'hb-st1' }] }],
    trainers: [{ id: 't1', name: 'Red', inventory: { 'hb-it1': { id: 'hb-it1', quantity: 1 } } }],
  };

  it('lists the species using an ability, the moves inflicting a status, Pokémon and bags, never the entry itself', () => {
    expect(findReferences('hb-ab1', sources)).toEqual(['species Voltmouse', 'Pokémon Sparky']);
    expect(findReferences('hb-st1', sources)).toEqual(['move Zap Lash', 'Pokémon Sparky']);
    expect(findReferences('hb-mv1', sources)).toEqual(['species Voltmouse']);
    expect(findReferences('hb-it1', sources)).toEqual(['trainer Red']);
  });

  it('an override is never "used by" anything: deleting it brings the official entry back', () => {
    expect(findReferences('static', sources)).toEqual([]);
  });

  it('the confirmation names them and says what happens', () => {
    expect(deleteMessage('ability', 'Fraying', ['species Voltmouse'])).toMatch(/used by:\n• species Voltmouse[\s\S]*show as "Missing"/);
    expect(deleteMessage('ability', 'Fraying', [])).toBe('Delete ability "Fraying"? This cannot be undone.');
  });
});

describe('the battle log names homebrew entries, not their ids', () => {
  it('"afflicted with Bleeding", not the hb- id', () => {
    campaign = openCampaign({
      conditions: [{ id: 'hb-bleed2', name: 'Bleeding', triggers: [] }],
      abilities: [{ id: 'hb-ab3', name: 'Hex Touch', triggers: [{ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'hb-bleed2' } }] }] }],
    });
    const res = runBattle(campaign, { player: [instance('a', 'p1', { ability_id: 'hb-ab3' })], opponent: [instance('f', 'p2')] });
    const log = JSON.stringify(res);
    expect(log).toContain('afflicted with Bleeding');
    expect(log).not.toContain('afflicted with hb-bleed2');
  });
});

describe('dangling references after a delete', () => {
  it('show as "Missing: <id>" in editors and on the sheet', () => {
    rememberLabels([{ id: 'hb-kept', name: 'Kept' }]);
    expect(displayName('hb-kept')).toBe('Kept');
    expect(displayName('hb-deleted1')).toBe('Missing: hb-deleted1');
  });

  it('are inert in battle: a deleted held item, ability, status, weather and move do nothing and never crash', () => {
    campaign = openCampaign({});
    const mon = instance('a', 'p1', { held_item_id: 'hb-gone1', ability_id: 'hb-gone2', status_conditions: [{ type: 'hb-gone3', turns_active: 1 }], moveset: ['splash', 'hb-gone4'] });
    const res = runBattle(campaign, { player: [mon], opponent: [instance('f', 'p2')], field_effects: { weather: 'hb-gone5', terrain: 'hb-gone6' } });
    expect(res.hp('a')).toBe(200);
    expect(res.hp('f')).toBe(200);
  });

  it('a rule naming a deleted status applies nothing harmful: the badge lands but carries no rules', () => {
    campaign = openCampaign({ abilities: [{ id: 'hb-ab2', name: 'Hex Touch', triggers: [{ event: { id: 'on_turn_end' }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'No Status' } }], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'hb-gone7' } }] }] }] });
    const first = runBattle(campaign, { player: [instance('a', 'p1', { ability_id: 'hb-ab2' })], opponent: [instance('f', 'p2')] });
    const second = runBattle(campaign, { player: [first.after('a')], opponent: [instance('f', 'p2')] });
    expect(second.hp('a')).toBe(200);
  });
});
