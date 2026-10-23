import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useDialogStore } from '../../../store/zustand/useDialogStore';

const campaignDoc = { current: null as any };
vi.mock('../../../hooks/useFirebaseSync', () => ({ useFirebaseSync: () => ({ data: campaignDoc.current, loading: false, error: null }) }));
const migrate = vi.fn();
vi.mock('../../../firebase/migrations/idsMigrationFirestore', () => ({ migrateCampaign: (id: string) => migrate(id) }));
vi.mock('../../../firebase/db', () => ({ getCustomList: vi.fn(async () => []) }));
vi.mock('../../../firebase/config', () => ({ db: {} }));
const uid = { current: 'dm' };
vi.mock('../../../store/zustand/useAuthStore', () => ({ useAuthStore: (sel: any) => sel({ user: { uid: uid.current } }) }));

import { CampaignDataGate } from '../CampaignDataGate';
import { campaignIdFromLocation } from '../../../utils/campaignRoute';
import { migrationSummaryText, DATA_VERSION } from '../../../firebase/migrations/idsMigration';

const page = (path: string) => render(<MemoryRouter initialEntries={[path]}><CampaignDataGate><div>the page</div></CampaignDataGate></MemoryRouter>);

describe('CampaignDataGate (IDS_PLAN phase 3)', () => {
  beforeEach(() => { migrate.mockReset(); useDialogStore.getState().close(null); });

  it('finds the campaign of a route', () => {
    expect(campaignIdFromLocation('/dm/battle/c1', '')).toBe('c1');
    expect(campaignIdFromLocation('/trainer/c2', '')).toBe('c2');
    expect(campaignIdFromLocation('/trainer/manager', '?campaignId=c3')).toBe('c3');
    expect(campaignIdFromLocation('/trainer/manager', '')).toBe('');
    expect(campaignIdFromLocation('/settings', '')).toBe('');
  });

  it("a player of an unmigrated campaign sees a notice, not the page, and nothing is written", () => {
    campaignDoc.current = { dm_id: 'dm' };
    uid.current = 'alice';
    page('/trainer/c1');
    expect(screen.getByText(/Your DM needs to open the campaign once to update it/)).toBeDefined();
    expect(screen.queryByText('the page')).toBeNull();
    expect(migrate).not.toHaveBeenCalled();
  });

  it('the DM sees "Updating campaign data…" while it runs, then the summary with unresolved references', async () => {
    campaignDoc.current = { dm_id: 'dm' };
    uid.current = 'dm';
    migrate.mockResolvedValue({ alreadyCurrent: false, renamedDocs: 3, updatedDocs: 2, unresolved: ['conditions: Bleeed (abilities Typo)'], skipped: [], speciesRewritten: 0 });
    page('/dm/battle/c1');
    expect(screen.getByText('Updating campaign data…')).toBeDefined();
    expect(migrate).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(useDialogStore.getState().dialog?.title).toBe('Campaign data updated'));
    expect(useDialogStore.getState().dialog?.message).toContain('Bleeed');
  });

  it('a migrated campaign shows the page; pages without a campaign are untouched', async () => {
    campaignDoc.current = { dm_id: 'dm', data_version: DATA_VERSION };
    page('/dm/battle/c1');
    expect(await screen.findByText('the page')).toBeDefined();
    expect(migrate).not.toHaveBeenCalled();
  });

  it('two campaign pages opened at once run the update once and show the summary once', async () => {
    campaignDoc.current = { dm_id: 'dm' };
    uid.current = 'dm';
    let finish: (v: any) => void = () => {};
    migrate.mockImplementation(() => new Promise(r => { finish = r; }));
    page('/dm/battle/c9');
    page('/trainer/manager?campaignId=c9');
    expect(migrate).toHaveBeenCalledTimes(1);
    finish({ alreadyCurrent: false, renamedDocs: 0, updatedDocs: 1, unresolved: [], skipped: [], speciesRewritten: 0, spellingsRewritten: 2, notes: [] });
    await waitFor(() => expect(useDialogStore.getState().dialog?.title).toBe('Campaign data updated'));
    useDialogStore.getState().close(null);
    await new Promise(r => setTimeout(r, 20));
    expect(useDialogStore.getState().dialog).toBeNull();
  });

  it('a run that finds the campaign already current shows no dialog', async () => {
    campaignDoc.current = { dm_id: 'dm' };
    uid.current = 'dm';
    migrate.mockResolvedValue({ alreadyCurrent: true, renamedDocs: 0, updatedDocs: 0, unresolved: [], skipped: [], speciesRewritten: 0, spellingsRewritten: 0, notes: [] });
    page('/dm/battle/c8');
    await waitFor(() => expect(migrate).toHaveBeenCalledWith('c8'));
    await new Promise(r => setTimeout(r, 20));
    expect(useDialogStore.getState().dialog).toBeNull();
  });

  it('a step with nothing to do says so instead of "Updated 0 records"', () => {
    const text = migrationSummaryText({ alreadyCurrent: false, renamedDocs: 0, updatedDocs: 0, unresolved: [], skipped: [], speciesRewritten: 0, spellingsRewritten: 0, notes: [] });
    expect(text).toMatch(/^Nothing to update/);
    expect(text).not.toMatch(/Updated 0/);
  });

  it('summary text', () => {
    expect(migrationSummaryText({ alreadyCurrent: false, renamedDocs: 1, updatedDocs: 0, unresolved: [], skipped: ['c (owner x is not in this campaign)'], speciesRewritten: 0, spellingsRewritten: 0, notes: [] }))
      .toMatch(/1 homebrew entry a permanent ID[\s\S]*c \(owner x/);
    // a campaign already on ids (version 2) only has its dex numbers rewritten (version 3)
    const v3 = migrationSummaryText({ alreadyCurrent: false, renamedDocs: 0, updatedDocs: 2, unresolved: [], skipped: [], speciesRewritten: 2, spellingsRewritten: 0, notes: [] });
    expect(v3).not.toMatch(/permanent ID/);
    expect(v3).toMatch(/2 Pokémon now name their species/);
  });
});
