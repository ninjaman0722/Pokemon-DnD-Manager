import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { LogIn, ArrowRight } from 'lucide-react';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { joinCampaign } from '../firebase/db';
import type { Campaign } from '../schema';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { showAlert } from '../store/zustand/useDialogStore';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { PageHeader } from '../components/molecules/PageHeader';

/**
 * /join/:campaignId — the campaign invite link a DM copies from Home. The campaign ID is the
 * invite secret (as with Join-by-ID); firestore.rules let a signed-in user add only their own uid.
 * Never joins without the click.
 */
const JoinCampaign: React.FC = () => {
  const { campaignId = '' } = useParams<{ campaignId: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  // A decoded "%2F" would make doc() throw; such an id can't be a campaign anyway.
  const validId = campaignId && !campaignId.includes('/') ? campaignId : '';
  const { data: campaign, loading, error } = useFirebaseSync<Campaign>('campaigns', validId);
  const [joining, setJoining] = useState(false);

  // Same matching as Home (legacy campaigns stored a name or email instead of the uid).
  const ids = [user?.uid, user?.displayName, user?.email].filter(Boolean) as string[];
  const isDM = !!campaign && ids.includes(campaign.dm_id);
  const isMember = !!campaign && ids.some(id => campaign.player_ids?.includes(id));
  const playerCount = campaign?.player_ids?.length || 0;

  const openSheet = () => navigate(`/trainer/manager?campaignId=${campaignId}`);
  const openDM = () => navigate(`/dm/manager?campaignId=${campaignId}`);

  const handleJoin = async () => {
    if (!user || !campaign) return;
    setJoining(true);
    try {
      await joinCampaign(campaign.id, user.uid);
      openSheet(); // where a player lands after joining from Home: their character sheet
    } catch (err) {
      console.error('Failed to join campaign:', err);
      setJoining(false);
      showAlert('Could not join this campaign. Check the link and try again.', 'Error');
    }
  };

  let body: React.ReactNode;
  if (validId && loading && !error) {
    body = <Typography component="p" className="text-body text-[var(--text-subtle)]">Loading invite...</Typography>;
  } else if (!campaign || error) {
    body = (
      <>
        <div>
          <Typography component="h2" className="text-section text-[var(--text-core)]">Campaign not found</Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">
            This invite link doesn't match a campaign. It may have been deleted, or the link was copied incompletely. Ask your DM for a new one.
          </Typography>
        </div>
        <Button variant="action" fullWidth onClick={() => navigate('/')}>Back to campaigns</Button>
      </>
    );
  } else {
    const summary = (
      <div className="min-w-0">
        <Typography component="h2" className="text-section text-[var(--text-core)] truncate" title={campaign.name}>{campaign.name}</Typography>
        <Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)]">
          {isDM ? 'Run by you' : 'Pokémon tabletop campaign'} · {playerCount} {playerCount === 1 ? 'player' : 'players'}
        </Typography>
      </div>
    );
    const note = (text: string) => <Typography component="p" className="text-body text-[var(--text-subtle)]">{text}</Typography>;
    const openButton = (onClick: () => void, label: string) => (
      <Button variant="primary" fullWidth onClick={onClick}>{label} <ArrowRight size={18} /></Button>
    );
    body = isDM ? (
      <>
        {summary}
        {note("This is your campaign. Share this link with your players so they can join.")}
        {openButton(openDM, 'Open campaign')}
      </>
    ) : isMember ? (
      <>
        {summary}
        {note("You're already in this campaign.")}
        {openButton(openSheet, 'Open character sheet')}
      </>
    ) : (
      <>
        {summary}
        {note("You've been invited to join as a player. Your DM will link a trainer to your account.")}
        <div className="flex flex-col sm:flex-row-reverse gap-2">
          <Button variant="primary" fullWidth onClick={handleJoin} disabled={joining}>
            <LogIn size={18} /> {joining ? 'Joining...' : 'Join campaign'}
          </Button>
          <Button variant="action" fullWidth onClick={() => navigate('/')} disabled={joining}>Not now</Button>
        </div>
      </>
    );
  }

  return (
    <main className="p-4 sm:p-6 md:p-8 max-w-lg mx-auto w-full">
      <PageHeader title="Campaign invite" />
      <Card variant="panel" padding="lg" className="flex flex-col gap-4">{body}</Card>
    </main>
  );
};

export default JoinCampaign;
