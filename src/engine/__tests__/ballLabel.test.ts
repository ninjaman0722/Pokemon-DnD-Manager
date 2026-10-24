import { describe, it, expect } from 'vitest';
import { ballLabel } from '../catching';
import { rememberLabels } from '../../utils/slug';

// UI_AUDIT #6: a campaign ball shows its name in the catch screen and the Poké Ball pickers, not "Hb Vuytgf…"
describe('ballLabel', () => {
  it("names a homebrew ball by its label", () => {
    rememberLabels([{ id: 'hb-cometball1', name: 'Comet Ball' }]);
    expect(ballLabel('hb-cometball1')).toBe('Comet Ball');
  });
  it('keeps the official labels', () => {
    expect(ballLabel('poke-ball')).toBe('Poké Ball');
    expect(ballLabel('great-ball')).toBe('Great Ball');
  });
});
