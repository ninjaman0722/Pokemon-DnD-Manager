import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/zustand/useAuthStore';
import { useFirebaseSync } from '../../hooks/useFirebaseSync';
import { showAlert } from '../../store/zustand/useDialogStore';
import { getCustomList } from '../../firebase/db';
import { CUSTOM_KINDS, DATA_VERSION, migrationSummaryText, type MigrationSummary } from '../../firebase/migrations/idsMigration';
import { campaignIdFromLocation } from '../../utils/campaignRoute';
import { migrateCampaign } from '../../firebase/migrations/idsMigrationFirestore';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';

const Notice: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="max-w-xl mx-auto p-6 md:p-12">
    <Card variant="panel" className="p-card" role="status">
      <Typography component="h2" className="text-section text-[var(--text-core)] mb-2">{title}</Typography>
      <Typography component="p" className="text-body text-[var(--text-subtle)]">{children}</Typography>
    </Card>
  </div>
);

// One run per campaign at a time: two campaign pages opened quickly (or a remount) share the run, and only the one
// that started it shows the summary.
const running = new Map<string, Promise<MigrationSummary>>();
function migrateOnce(campaignId: string): { run: Promise<MigrationSummary>; first: boolean } {
  const existing = running.get(campaignId);
  if (existing) return { run: existing, first: false };
  const run = migrateCampaign(campaignId).finally(() => running.delete(campaignId));
  running.set(campaignId, run);
  return { run, first: true };
}

function CampaignDataCheck({ campaignId, children }: { campaignId: string; children: React.ReactNode }) {
  const uid = useAuthStore((s) => s.user?.uid);
  const { data: campaign, loading } = useFirebaseSync<any>('campaigns', campaignId);
  const [migrating, setMigrating] = useState(false);
  const [failed, setFailed] = useState(false);
  const attempted = useRef(false); // once per visit: a retry is opening the campaign again
  const [labelsReady, setLabelsReady] = useState(false);
  const current = Number(campaign?.data_version ?? 1) >= DATA_VERSION;
  const isDM = !!campaign && !!uid && campaign.dm_id === uid;

  // The campaign's DM runs the one-time migration (players can't write the data)
  useEffect(() => {
    if (!campaign || current || !isDM || attempted.current) return;
    attempted.current = true;
    setMigrating(true);
    const { run, first } = migrateOnce(campaignId);
    run
      // a run that found the campaign already current (another page finished it) has nothing to tell
      .then((summary) => { if (first && !summary.alreadyCurrent) showAlert(migrationSummaryText(summary), 'Campaign data updated'); })
      .catch((err) => {
        console.error('Campaign data update failed', err);
        setFailed(true);
        showAlert('Updating the campaign data failed. Open the campaign again to retry: it picks up where it stopped.', 'Update failed');
      })
      .finally(() => setMigrating(false));
  }, [campaign, current, isDM, campaignId]);

  // Homebrew labels (displayName of 'hb-' ids) are loaded before the page shows any of them
  useEffect(() => {
    if (!current) return;
    let active = true;
    Promise.all(CUSTOM_KINDS.map((kind) => getCustomList(campaignId, kind).catch(() => [])))
      .finally(() => { if (active) setLabelsReady(true); });
    return () => { active = false; };
  }, [current, campaignId]);

  if (loading || !campaign) return <>{children}</>;
  if (!current && !isDM) return <Notice title="This campaign needs an update">Your DM needs to open the campaign once to update it. Then reload this page.</Notice>;
  if (failed) return <Notice title="Campaign data update failed">Open the campaign again to retry: the update picks up where it stopped.</Notice>;
  if (!current || migrating) return <Notice title="Updating campaign data…">Moving saved Pokémon and homebrew to permanent IDs. This happens once and takes a few seconds.</Notice>;
  if (!labelsReady) return null;
  return <>{children}</>;
}

/**
 * Wraps every signed-in page: a campaign page waits until the campaign's data is on the current shape
 * (DOCS/homebrew/IDS_PLAN.md). The DM's visit migrates it; a player sees a notice instead of broken data.
 */
export const CampaignDataGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const campaignId = campaignIdFromLocation(location.pathname, location.search);
  if (!campaignId) return <>{children}</>;
  return <CampaignDataCheck key={campaignId} campaignId={campaignId}>{children}</CampaignDataCheck>;
};
