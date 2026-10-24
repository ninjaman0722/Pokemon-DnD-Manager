// UI_AUDIT #13: roll prompts and log lines named a homebrew move by its raw id ("hb jjouay… lands a critical hit").
// Engine text names entities through logName (a homebrew id -> its saved name), here through the production chain.
import { describe, it, expect, afterEach } from 'vitest';
import { openCampaign, instance, runBattle, type Campaign } from './helpers/homebrewE2E';

let campaign: Campaign | undefined;
afterEach(() => campaign?.close());

describe('homebrew names in roll prompts and logs (UI_AUDIT #13)', () => {
  it("a homebrew move's hit, crit and damage prompts use its name, never its id", () => {
    campaign = openCampaign({
      moves: [{ id: 'hb-comet7', name: 'Comet Strike', type: 'normal', category: 'physical', power: 80, accuracy: 90, pp: 10, triggers: [] }],
    });
    const res = runBattle(campaign, {
      player: [instance('a', 'p1', { moveset: ['hb-comet7'] })], opponent: [instance('f', 'p2')], actions: { a: 'hb-comet7' },
    });
    const labels = (res.rolls || []).map((r: any) => r.label);
    expect(labels.some((l: string) => /Comet Strike/.test(l))).toBe(true);
    expect(labels.filter((l: string) => /comet7|\bhb\b/i.test(l))).toEqual([]);
    expect((res.logs || []).filter((l: string) => /comet7|\bhb\b/i.test(l))).toEqual([]);
  });
});
