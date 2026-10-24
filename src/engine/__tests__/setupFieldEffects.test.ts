import { describe, it, expect } from 'vitest';
import { setupFieldEffects } from '../battleSetup';

// UI_AUDIT #2: Battle Setup's weather / terrain / room / hazards reach the battle (session.field_effects)
describe('setupFieldEffects', () => {
  it('carries the picked field, homebrew ids included', () => {
    expect(setupFieldEffects({ weather: 'hb-meteor', terrain: 'Grassy', room: 'Trick Room', playerHazards: { 'Stealth Rock': true }, opponentHazards: { 'hb-shards': true } }))
      .toEqual({ weather: 'hb-meteor', terrain: 'Grassy', room: 'Trick Room', trickRoom: true, playerHazards: { 'Stealth Rock': true }, opponentHazards: { 'hb-shards': true } });
  });
  it('defaults to a clear field', () => {
    expect(setupFieldEffects({})).toMatchObject({ weather: 'Clear', terrain: 'None', room: 'None', trickRoom: false, playerHazards: {}, opponentHazards: {} });
  });
});
