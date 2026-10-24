import { describe, it, expect } from 'vitest';
import { setupFieldEffects } from '../battleSetup';
import { sideConditionRules, SideConditionMechanics } from '../data/fields';

// UI_AUDIT #2: Battle Setup's weather / terrain / room / hazards reach the battle (session.field_effects)
describe('setupFieldEffects', () => {
  it('carries the picked field, homebrew ids included', () => {
    expect(setupFieldEffects({ weather: 'hb-meteor', terrain: 'Grassy', room: 'Trick Room', playerHazards: { 'Stealth Rock': true }, opponentHazards: { 'hb-shards': true } }))
      .toMatchObject({ weather: 'hb-meteor', terrain: 'Grassy', room: 'Trick Room', trickRoom: true, playerHazards: { 'Stealth Rock': true }, opponentHazards: { 'hb-shards': true } });
  });
  it('defaults to a clear field', () => {
    expect(setupFieldEffects({})).toMatchObject({ weather: 'Clear', terrain: 'None', room: 'None', trickRoom: false, playerHazards: {}, opponentHazards: {} });
  });
  // UI_AUDIT #18: side conditions picked at setup (official or homebrew) start the battle on that side
  it('carries the side conditions picked for each side, and the engine reads them', () => {
    const field_effects = setupFieldEffects({ playerSideConditions: { Reflect: true }, opponentSideConditions: { 'hb-nebula': true } });
    expect(field_effects.playerSideConditions).toEqual({ Reflect: true });
    expect(field_effects.opponentSideConditions).toEqual({ 'hb-nebula': true });
    expect(sideConditionRules({ side: 'player' }, { field_effects })).toEqual(SideConditionMechanics.reflect);
  });
});
