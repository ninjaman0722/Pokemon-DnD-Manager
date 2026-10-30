import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, LogIn, LogOut, User, Copy, Check, Trash2, Settings, Swords, Database, Scroll } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { createCampaign, joinCampaign, deleteCampaign, leaveCampaign, updateCampaign } from '../firebase/db';
import type { Campaign } from '../schema';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Modal } from '../components/atoms/Modal';
import { showAlert, showConfirm, showPrompt } from '../store/zustand/useDialogStore';
import { useAuthStore } from '../store/zustand/useAuthStore';
import { Checkbox } from '../components/atoms/Checkbox';
import { Select } from '../components/atoms/Select';
import { ABILITY_SCORE_METHODS, abilityScoreMethodOf, playersMayEditAbilityScores, type AbilityScoreMethod } from '../utils/abilityScores';
import { PageHeader, SectionHeader } from '../components/molecules/PageHeader';
import { CopyLinkButton } from '../components/common/CopyLinkButton';
import { BagMoneySettings } from '../components/organisms/BagMoneySettings';
import { LevellingSettings } from '../components/organisms/LevellingSettings';
import { levellingOf, type LevellingSettings as LevellingValue } from '../utils/levelling';
import { bagSettingsOf, type BagSettings } from '../utils/bagMoney';
import { RarityWeightsSettings } from '../components/organisms/RarityWeightsSettings';
import { rarityWeightsOf, type Rarity } from '../utils/encounters';

const Home: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const [newCampaignName, setNewCampaignName] = useState('');
  const [joinCampaignId, setJoinCampaignId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New state variables for Campaign Settings
  const [selectedSettingsCampaign, setSelectedSettingsCampaign] = useState<Campaign | null>(null);
  const [settingsCampaignName, setSettingsCampaignName] = useState('');
  const [settingsPermissions, setSettingsPermissions] = useState({ canOrganizeBox: true });
  const [settingsAbilityMethod, setSettingsAbilityMethod] = useState<AbilityScoreMethod>('manual');
  const [settingsPlayersEditScores, setSettingsPlayersEditScores] = useState(true);
  const [settingsAreaMap, setSettingsAreaMap] = useState(false);
  const [settingsBag, setSettingsBag] = useState<BagSettings>(bagSettingsOf(null));
  const [settingsLevelling, setSettingsLevelling] = useState<LevellingValue>(levellingOf(null));
  const [settingsWeights, setSettingsWeights] = useState<Record<Rarity, number>>(rarityWeightsOf(null));

  // Fetch all campaigns
  const { data: allCampaigns, loading } = useFirebaseCollection<Campaign>('campaigns');

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCampaignName.trim() && user) {
      const id = await createCampaign(newCampaignName.trim(), user.uid);
      setNewCampaignName('');
      // the roster is offered as a skippable first step (DOCS/encounters/DESIGN.md §1)
      navigate(`/dm/roster?campaignId=${id}&new=1`);
    }
  };

  const handleJoinCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCampaignId.trim() && user) {
      await joinCampaign(joinCampaignId.trim(), user.uid);
      setJoinCampaignId('');
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteCampaign = async (campaign: Campaign) => {
    const val = await showPrompt("Delete Campaign", `Type "${campaign.name}" to confirm`);
    if (val === null) return;
    if (val === campaign.name) {
      await deleteCampaign(campaign.id);
    } else {
      showAlert("Campaign name did not match.", "Error");
    }
  };

  const handleLeaveCampaign = async (campaignId: string) => {
    if (await showConfirm("Are you sure you want to leave this campaign?", { title: "Leave Campaign", isDangerous: true }) && user) {
      await leaveCampaign(campaignId, user.uid);
    }
  };

  const handleSaveCampaignSettings = async () => {
    if (selectedSettingsCampaign && settingsCampaignName.trim()) {
      await updateCampaign(selectedSettingsCampaign.id, {
        name: settingsCampaignName.trim(),
        permissions: settingsPermissions,
        ability_score_method: settingsAbilityMethod,
        players_edit_ability_scores: settingsPlayersEditScores,
        player_area_map: settingsAreaMap,
        ...settingsBag,
        ...settingsLevelling,
        encounter_rarity_weights: settingsWeights
      } as Partial<Campaign>);
      setSelectedSettingsCampaign(null);
    }
  };

  if (!user) {
    const features: [typeof User, string, string][] = [
      [User, 'Trainer sheets', 'Party, bag, PC box and badges for every player.'],
      [Swords, 'Encounter manager', 'Turn order, status, stat stages and the damage log.'],
      [Database, 'PC box', 'Box storage with drag and drop, shared with players.'],
      [Scroll, 'Homebrew', 'Custom species, moves, abilities, items, types and rules.'],
    ];
    return (
      <div className="w-full min-h-[88vh] flex items-center p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center max-w-6xl w-full mx-auto">
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Typography variant="h1" className="text-title max-sm:text-2xl text-[var(--text-core)]">PokeVTT</Typography>
              <Typography component="p" className="text-body text-[var(--text-subtle)] max-w-xl">
                A campaign companion for Pokémon tabletop games: trainer sheets, battles run by the table's own dice, and homebrew rules.
              </Typography>
            </div>

            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {features.map(([Icon, title, text]) => (
                <li key={title} className="flex items-start gap-3 p-card rounded-card bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                  <Icon size={18} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
                  <div>
                    <Typography component="h2" className="text-card text-[var(--text-core)]">{title}</Typography>
                    <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-0.5">{text}</Typography>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5">
            <Card variant="panel" padding="lg" className="w-full max-w-md lg:ml-auto flex flex-col gap-4">
              <div>
                <Typography component="h2" className="text-section text-[var(--text-core)]">Sign in</Typography>
                <Typography component="p" className="text-body text-[var(--text-subtle)]">
                  Open your campaigns, edit homebrew rules, and launch sessions.
                </Typography>
              </div>
              <Button onClick={() => navigate('/login')} variant="primary" fullWidth>
                <LogIn size={18} />
                Sign in
              </Button>
              <Typography component="p" className="text-meta text-[var(--text-subtle)]">
                Email or Google sign-in.
              </Typography>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  const campaignsList = allCampaigns || [];

  const dmCampaigns = campaignsList.filter(c =>
    user && (c.dm_id === user.uid || c.dm_id === user.displayName || c.dm_id === user.email)
  );
  const playerCampaigns = campaignsList.filter(c =>
    user && (
      c.player_ids?.includes(user.uid) ||
      (user.displayName && c.player_ids?.includes(user.displayName)) ||
      (user.email && c.player_ids?.includes(user.email))
    )
  );

  // A copyable ID (mono: it is typed or pasted back somewhere), 44px copy button.
  const idChip = (label: string, value: string, copyLabel: string) => (
    <div className="flex items-center gap-1 min-w-0 pl-3 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
      <Typography component="span" className="text-meta text-[var(--text-subtle)] shrink-0">{label}</Typography>
      <Typography component="span" className="font-mono text-meta text-[var(--text-core)] truncate" title={value}>{value}</Typography>
      <Button variant="ghost" aria-label={copyLabel} title={copyLabel} onClick={(e) => { e.stopPropagation(); handleCopyId(value); }} className="w-11 min-w-11 h-11 p-0 shrink-0">
        {copiedId === value ? <Check size={14} className="text-[var(--color-success)]" /> : <Copy size={14} />}
      </Button>
    </div>
  );

  const loadingNote = <Typography component="p" className="text-body text-[var(--text-subtle)]">Loading campaigns...</Typography>;

  return (
    <div className="min-h-[88vh]">
      <main className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto w-full space-y-10">
        <PageHeader title="Campaigns" description="Run your own campaigns or join one as a player." />

        <section aria-labelledby="dm-campaigns">
          <SectionHeader as="h2" title={<Typography component="span" id="dm-campaigns">Campaigns you run</Typography>} count={loading ? undefined : dmCampaigns.length} />
          <Typography component="p" className="text-body text-[var(--text-subtle)] -mt-2 mb-4">Manage NPCs and custom content, and launch live sessions.</Typography>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {loading ? loadingNote : dmCampaigns.map(campaign => (
              <Card key={campaign.id} variant="panel" padding="md" className="flex flex-col gap-3">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0 pt-2">
                    <Typography component="h3" className="text-card text-[var(--text-core)] truncate" title={campaign.name}>{campaign.name}</Typography>
                    <Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)]">{campaign.player_ids?.length || 0} {(campaign.player_ids?.length || 0) === 1 ? 'player' : 'players'}</Typography>
                  </div>
                  <Button
                    variant="ghost"
                    className="w-11 min-w-11 h-11 p-0 shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSettingsCampaign(campaign);
                      setSettingsCampaignName(campaign.name);
                      // unset = allowed (schema default, firestore.rules canOrganizeBox != false): showing it unticked made a rename save false
                      setSettingsPermissions({ canOrganizeBox: campaign.permissions?.canOrganizeBox !== false });
                      setSettingsAbilityMethod(abilityScoreMethodOf(campaign));
                      setSettingsPlayersEditScores(playersMayEditAbilityScores(campaign));
                      setSettingsAreaMap((campaign as unknown as Record<string, unknown>).player_area_map === true);
                      setSettingsBag(bagSettingsOf(campaign as unknown as Record<string, unknown>));
                      setSettingsLevelling(levellingOf(campaign as unknown as Record<string, unknown>));
                      setSettingsWeights(rarityWeightsOf(campaign as unknown as Record<string, unknown>));
                    }}
                    title="Campaign Settings"
                    aria-label={`Settings for ${campaign.name}`}
                  >
                    <Settings size={18} />
                  </Button>
                </div>

                {idChip('ID', campaign.id, 'Copy Campaign ID')}

                <div className="mt-auto flex flex-col gap-2">
                  <CopyLinkButton path={`/join/${campaign.id}`} label="Copy invite link" toastMessage="Invite link copied" fullWidth />
                  <Button variant="action" fullWidth onClick={() => navigate(`/dm/manager?campaignId=${campaign.id}`)}>
                    Enter Campaign
                  </Button>
                </div>
              </Card>
            ))}

            <Card variant="dashed" padding="md" className="flex flex-col justify-center">
              <form onSubmit={handleCreateCampaign} className="w-full space-y-3">
                <Typography component="h3" className="text-card text-[var(--text-core)]">New campaign</Typography>
                <Input
                  type="text"
                  value={newCampaignName}
                  onChange={(e) => setNewCampaignName(e.target.value)}
                  placeholder="New Campaign Name"
                  aria-label="New campaign name"
                  required
                />
                <Button type="submit" variant="primary" fullWidth>
                  <Plus size={18} /> Create Campaign
                </Button>
              </form>
            </Card>
          </div>
        </section>

        <section aria-labelledby="player-campaigns">
          <SectionHeader as="h2" title={<Typography component="span" id="player-campaigns">Campaigns you play</Typography>} count={loading ? undefined : playerCampaigns.length} />
          <Typography component="p" className="text-body text-[var(--text-subtle)] -mt-2 mb-4">Your character sheets, and the live sessions you can join.</Typography>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {loading ? loadingNote : playerCampaigns.map(campaign => (
              <Card key={campaign.id} variant="panel" padding="md" className="flex flex-col gap-3">
                <Typography component="h3" className="text-card text-[var(--text-core)] truncate pt-2" title={campaign.name}>{campaign.name}</Typography>

                {/* The DM links a trainer to this ID (Trainer Manager > Edit Profile > Player Account). */}
                {user && idChip('Your player ID', user.uid, 'Copy your player ID')}

                <div className="mt-auto flex flex-col gap-2">
                  <Button variant="action" fullWidth onClick={() => navigate(`/trainer/manager?campaignId=${campaign.id}`)}>
                    View Character Sheet
                  </Button>
                  <Button variant="danger" fullWidth onClick={(e) => { e.stopPropagation(); handleLeaveCampaign(campaign.id); }}>
                    <LogOut size={16} /> Leave Campaign
                  </Button>
                </div>
              </Card>
            ))}

            <Card variant="dashed" padding="md" className="flex flex-col justify-center">
              <form onSubmit={handleJoinCampaign} className="w-full space-y-3">
                <Typography component="h3" className="text-card text-[var(--text-core)]">Join a campaign</Typography>
                <Input
                  type="text"
                  value={joinCampaignId}
                  onChange={(e) => setJoinCampaignId(e.target.value)}
                  placeholder="Campaign ID to Join"
                  aria-label="Campaign ID to join"
                  className="font-mono"
                  required
                />
                <Button type="submit" variant="action" fullWidth>
                  <LogIn size={18} /> Join Campaign
                </Button>
              </form>
            </Card>
          </div>
        </section>
      </main>

      {selectedSettingsCampaign && (
        <Modal
          isOpen={!!selectedSettingsCampaign}
          onClose={() => setSelectedSettingsCampaign(null)}
          title="Campaign Settings"
        >
          <div className="space-y-6">
            <div>
              <Typography variant="label" className="mb-1 block">Campaign Name</Typography>
              <Input
                value={settingsCampaignName}
                onChange={(e) => setSettingsCampaignName(e.target.value)}
                placeholder="Campaign Name"
                fullWidth
              />
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Player Permissions</Typography>
              <div className="flex items-center gap-1 bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]">
                <Checkbox
                  id="canOrganizeBox"
                  checked={settingsPermissions.canOrganizeBox}
                  onChange={(e) => setSettingsPermissions({ ...settingsPermissions, canOrganizeBox: e.target.checked })}
                />
                <label htmlFor="canOrganizeBox" className="flex-1 py-3 text-body text-[var(--text-core)] cursor-pointer select-none">
                  Allow players to organize PC boxes
                </label>
              </div>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Ability scores</Typography>
              <Select
                id="abilityScoreMethod"
                value={settingsAbilityMethod}
                onChange={(e) => setSettingsAbilityMethod(e.target.value as AbilityScoreMethod)}
                aria-label="Ability score method"
              >
                {ABILITY_SCORE_METHODS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
              </Select>
              <div className="mt-2 flex items-center gap-1 bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]">
                <Checkbox
                  id="playersEditAbilityScores"
                  checked={settingsPlayersEditScores}
                  onChange={(e) => setSettingsPlayersEditScores(e.target.checked)}
                />
                <label htmlFor="playersEditAbilityScores" className="flex-1 py-3 text-body text-[var(--text-core)] cursor-pointer select-none">
                  Allow players to edit their ability scores
                </label>
              </div>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Player area map</Typography>
              <div className="flex items-center gap-1 bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]">
                <Checkbox
                  id="playerAreaMap"
                  checked={settingsAreaMap}
                  onChange={(e) => setSettingsAreaMap(e.target.checked)}
                />
                <label htmlFor="playerAreaMap" className="flex-1 py-3 text-body text-[var(--text-core)] cursor-pointer select-none">
                  Show players an Areas map: the locations they've visited and the Pokémon they've seen or caught there
                </label>
              </div>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Bag & money</Typography>
              <BagMoneySettings value={settingsBag} onChange={setSettingsBag} />
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Levelling</Typography>
              <LevellingSettings value={settingsLevelling} onChange={setSettingsLevelling} />
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Pokémon</Typography>
              <Button variant="action" fullWidth onClick={() => navigate(`/dm/roster?campaignId=${selectedSettingsCampaign.id}`)}>
                <Database size={16} /> Campaign Pokémon: Team and Wild bans
              </Button>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Encounter rarity weights</Typography>
              <RarityWeightsSettings value={settingsWeights} onChange={setSettingsWeights} />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 flex flex-col gap-3">
              <Button
                variant="danger"
                fullWidth
                onClick={() => {
                  handleDeleteCampaign(selectedSettingsCampaign);
                  setSelectedSettingsCampaign(null);
                }}
              >
                <Trash2 size={16} /> Delete Campaign
              </Button>

              <div className="flex justify-end gap-2 mt-2">
                <Button variant="action" onClick={() => setSelectedSettingsCampaign(null)}>Cancel</Button>
                <Button variant="primary" onClick={handleSaveCampaignSettings}>Save Settings</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default Home;