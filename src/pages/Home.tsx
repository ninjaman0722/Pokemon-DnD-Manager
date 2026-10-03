import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gamepad2, ShieldAlert, Plus, LogIn, User, Copy, Check, Trash2, Settings, Swords, Database, Scroll, Sparkles } from 'lucide-react';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { createCampaign, joinCampaign, deleteCampaign, leaveCampaign, updateCampaign } from '../firebase/db';
import type { Campaign } from '../schema';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Modal } from '../components/atoms/Modal';
import { ConfirmModal } from '../components/atoms/ConfirmModal';
import { AlertModal } from '../components/atoms/AlertModal';
import { useAuthStore } from '../store/zustand/useAuthStore';

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const [newCampaignName, setNewCampaignName] = useState('');
  const [joinCampaignId, setJoinCampaignId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [promptModal, setPromptModal] = useState<{ isOpen: boolean, title: string, placeholder: string, onSubmit: (val: string) => void } | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean, title?: string, message: string, onConfirm: () => void, isDangerous?: boolean } | null>(null);
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);

  // New state variables for Campaign Settings
  const [selectedSettingsCampaign, setSelectedSettingsCampaign] = useState<Campaign | null>(null);
  const [settingsCampaignName, setSettingsCampaignName] = useState('');
  const [settingsPermissions, setSettingsPermissions] = useState({ canOrganizeBox: false });

  // Fetch all campaigns
  const { data: allCampaigns, loading } = useFirebaseCollection<Campaign>('campaigns');

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCampaignName.trim() && user) {
      await createCampaign(newCampaignName.trim(), user.uid);
      setNewCampaignName('');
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
    setPromptModal({
      isOpen: true,
      title: "Delete Campaign",
      placeholder: `Type "${campaign.name}" to confirm`,
      onSubmit: async (val: string) => {
        if (val === campaign.name) {
          await deleteCampaign(campaign.id);
        } else {
          setAlertModal({ isOpen: true, title: "Error", message: "Campaign name did not match." });
        }
      }
    });
  };

  const handleLeaveCampaign = async (campaignId: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Leave Campaign",
      message: "Are you sure you want to leave this campaign?",
      isDangerous: true,
      onConfirm: async () => {
        if (user) {
          await leaveCampaign(campaignId, user.uid);
        }
      }
    });
  };

  const handleSaveCampaignSettings = async () => {
    if (selectedSettingsCampaign && settingsCampaignName.trim()) {
      await updateCampaign(selectedSettingsCampaign.id, {
        name: settingsCampaignName.trim(),
        permissions: settingsPermissions
      });
      setSelectedSettingsCampaign(null);
    }
  };

  if (!user) {
    return (
      <div className="w-full min-h-[88vh] flex items-center justify-center p-6 relative overflow-hidden bg-[var(--bg-surface)] select-none">
        {/* Background Decorative Ambient Blobs */}
        <div className="absolute top-[10%] left-[5%] w-[21.875rem] h-[21.875rem] rounded-full bg-[var(--color-primary)]/5 blur-[90px] pointer-events-none animate-pulse duration-[8s]" />
        <div className="absolute bottom-[10%] right-[5%] w-[21.875rem] h-[21.875rem] rounded-full bg-[var(--color-secondary)]/5 blur-[90px] pointer-events-none animate-pulse duration-[12s]" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center max-w-6xl w-full mx-auto z-10">
          {/* Left Column: Bold Title & Frosted Highlights Grid */}
          <div className="lg:col-span-7 flex flex-col gap-6 text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 text-[var(--color-primary)] font-bold text-[10px] uppercase tracking-wider w-fit">
              <Sparkles size={12} /> Sandbox Engine v1.2
            </div>

            <div className="flex flex-col gap-3">
              <Typography variant="h1" className="text-4xl md:text-6xl font-display font-black tracking-tight leading-none">
                Poke<strong className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)]">VTT</strong> Portal
              </Typography>
              <Typography variant="h4" color="subtle" className="text-sm md:text-base font-medium tracking-normal leading-relaxed opacity-90">
                The ultimate sandbox campaign companion for Pokémon D&D. Streamline battle maps, automate homebrew rule systems, and sync campaign live-states instantly.
              </Typography>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
              <div className="p-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)]/75 hover:border-[var(--color-primary)]/40 hover:shadow-[var(--shadow-card)] transition-all flex gap-3 group">
                <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--color-primary)] group-hover:scale-105 transition-transform duration-300">
                  <User size={20} />
                </div>
                <div>
                  <Typography variant="body" className="font-bold text-sm leading-normal">Trainer Sheets</Typography>
                  <Typography variant="caption" color="subtle" className="text-xs leading-normal mt-0.5">Manage progressions, level logs, inventory arrays, and custom roles.</Typography>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)]/75 hover:border-[var(--color-primary)]/40 hover:shadow-[var(--shadow-card)] transition-all flex gap-3 group">
                <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--color-primary)] group-hover:scale-105 transition-transform duration-300">
                  <Swords size={20} />
                </div>
                <div>
                  <Typography variant="body" className="font-bold text-sm leading-normal">Encounter Manager</Typography>
                  <Typography variant="caption" color="subtle" className="text-xs leading-normal mt-0.5">Live turn order, status trackers, combat stages, and calculated damage logs.</Typography>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)]/75 hover:border-[var(--color-primary)]/40 hover:shadow-[var(--shadow-card)] transition-all flex gap-3 group">
                <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--color-primary)] group-hover:scale-105 transition-transform duration-300">
                  <Database size={20} />
                </div>
                <div>
                  <Typography variant="body" className="font-bold text-sm leading-normal">PC Box Logistics</Typography>
                  <Typography variant="caption" color="subtle" className="text-xs leading-normal mt-0.5">Mass storage grids, fast box drag-drops, and player sharing toggles.</Typography>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)]/75 hover:border-[var(--color-primary)]/40 hover:shadow-[var(--shadow-card)] transition-all flex gap-3 group">
                <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--color-primary)] group-hover:scale-105 transition-transform duration-300">
                  <Scroll size={20} />
                </div>
                <div>
                  <Typography variant="body" className="font-bold text-sm leading-normal">Homebrew Sandbox</Typography>
                  <Typography variant="caption" color="subtle" className="text-xs leading-normal mt-0.5">Custom element type forges, moveset creators, and custom math handlers.</Typography>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Sleek Glassmorphic Portal Entry Card */}
          <div className="lg:col-span-5 flex justify-center">
            <Card variant="glass" padding="lg" className="w-full max-w-md border border-[var(--border-subtle)]/80 relative overflow-hidden shadow-2xl flex flex-col gap-6 text-center" elevation={1}>
              <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-secondary)] to-[var(--color-primary)]" />

              <div className="inline-flex items-center justify-center p-5 bg-[var(--bg-panel)] rounded-2xl border border-[var(--border-subtle)] shadow-xl w-fit mx-auto relative overflow-hidden group">
                <div className="absolute inset-0 bg-gradient-to-tr from-[var(--color-primary)]/10 to-[var(--color-secondary)]/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                <Gamepad2 size={48} className="text-[var(--color-primary)] drop-shadow-[var(--shadow-card)] transition-transform duration-500 group-hover:rotate-6 group-hover:scale-105" />
              </div>

              <div className="space-y-2">
                <Typography variant="h3" className="text-xl font-bold">Lobby Access</Typography>
                <Typography variant="body" color="subtle" className="text-xs">
                  Access your active tabletop campaigns, edit custom rule scripts, and launch sessions.
                </Typography>
              </div>

              <div className="flex flex-col gap-3">
                <Button
                  onClick={() => navigate('/login')}
                  variant="primary"
                  fullWidth
                  className="py-4 text-base font-bold flex items-center justify-center gap-2 group shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-0.5"
                >
                  <LogIn size={18} />
                  Access PokeVTT Portal
                </Button>
                <Typography variant="caption" color="subtle" className="text-[11px] leading-relaxed block mt-1">
                  Requires email registration or Google credentials.
                </Typography>
              </div>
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

  return (
    <div className="min-h-[88vh] flex flex-col bg-[var(--bg-surface)] select-none">
      <main className="flex-grow p-6 md:p-8 max-w-6xl mx-auto w-full space-y-12">

        {/* DM Campaigns Section */}
        <section>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <Typography variant="h1" className="text-3xl flex items-center gap-3 font-display">
                <ShieldAlert className="text-[var(--color-hp-low)]" size={32} /> Campaigns You Run (DM)
              </Typography>
              <Typography variant="body" color="subtle" className="mt-1">Manage NPCs, Custom Content, and launch Live Sessions.</Typography>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {loading ? (
              <Typography variant="body" color="subtle" className="italic">Loading campaigns...</Typography>
            ) : dmCampaigns.map(campaign => (
              <Card key={campaign.id} variant="panel" interactive className="flex flex-col relative group overflow-hidden border-2 border-[var(--border-subtle)] hover:border-[var(--color-hp-low)]/50" elevation={1}>
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[var(--color-hp-low)] to-orange-500 opacity-50 group-hover:opacity-100 transition-opacity"></div>

                <div className="flex justify-between items-start mb-3 gap-2">
                  <Typography variant="h3" className="font-display truncate flex-1">{campaign.name}</Typography>

                  {/* Campaign Settings Gear Button */}
                  <Button
                    variant="ghost"
                    className="text-[var(--text-subtle)] hover:text-[var(--color-primary)] bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] p-1.5 rounded-md border border-[var(--border-subtle)] min-w-0 w-8 h-8 flex items-center justify-center cursor-pointer shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSettingsCampaign(campaign);
                      setSettingsCampaignName(campaign.name);
                      setSettingsPermissions(campaign.permissions || { canOrganizeBox: false });
                    }}
                    title="Campaign Settings"
                  >
                    <Settings size={16} />
                  </Button>
                </div>

                <div className="flex justify-between items-center gap-2 mb-6 w-full">
                  <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] px-2 py-1 rounded-lg border border-[var(--border-subtle)]/50 font-mono text-xs max-w-[68%] min-w-0">
                    <Typography component="span" className="truncate opacity-80" title={campaign.id}>ID: {campaign.id}</Typography>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleCopyId(campaign.id); }}
                      className="opacity-70 hover:opacity-100 hover:text-[var(--text-core)] transition-colors shrink-0 cursor-pointer"
                      title="Copy Campaign ID"
                    >
                      {copiedId === campaign.id ? <Check size={13} className="text-[var(--color-hp-high)]" /> : <Copy size={13} />}
                    </button>
                  </div>
                  <div className="flex items-center gap-1 bg-[var(--bg-surface)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]/50 shrink-0">
                    <Typography variant="body" as="span" className="font-black text-xs text-[var(--color-primary)]">{campaign.player_ids?.length || 0}</Typography>
                    <Typography variant="caption" className="text-[10px] font-bold tracking-wider uppercase opacity-55">Players</Typography>
                  </div>
                </div>

                <div className="mt-auto">
                  <Button
                    variant="action"
                    fullWidth
                    onClick={() => navigate(`/dm/manager?campaignId=${campaign.id}`)}
                  >
                    Enter Campaign
                  </Button>
                </div>
              </Card>
            ))}

            {/* Create Campaign Card */}
            <Card variant="ghost" className="flex flex-col items-center justify-center text-center min-h-[14.375rem] border border-[var(--border-subtle)]/80 relative p-6" elevation={1}>
              <form onSubmit={handleCreateCampaign} className="w-full space-y-4">
                <Input
                  type="text"
                  value={newCampaignName}
                  onChange={(e) => setNewCampaignName(e.target.value)}
                  placeholder="New Campaign Name"
                  className="text-center"
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                >
                  <Plus size={18} /> Create Campaign
                </Button>
              </form>
            </Card>
          </div>
        </section>

        {/* Player Campaigns Section */}
        <section>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <Typography variant="h1" className="text-3xl flex items-center gap-3 font-display">
                <User className="text-[var(--color-primary)]" size={32} /> Campaigns You Play
              </Typography>
              <Typography variant="body" color="subtle" className="mt-1">Manage your characters and join active VTT sessions.</Typography>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {loading ? (
              <Typography variant="body" color="subtle" className="italic">Loading campaigns...</Typography>
            ) : playerCampaigns.map(campaign => (
              <Card key={campaign.id} variant="panel" interactive className="flex flex-col relative group overflow-hidden border-2 border-[var(--border-subtle)] hover:border-[var(--color-primary)]/50" elevation={1}>
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[var(--color-primary)] to-cyan-500 opacity-50 group-hover:opacity-100 transition-opacity"></div>
                <Typography variant="h3" className="mb-3 font-display">{campaign.name}</Typography>

                <div className="mb-6 flex">
                  <Typography variant="caption" className="font-mono bg-[var(--bg-surface)] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)]/50 truncate max-w-full" title={campaign.dm_id}>
                    <strong className="opacity-60 mr-1.5 font-sans font-bold">DM:</strong>
                    {campaign.dm_id}
                  </Typography>
                </div>

                <div className="mt-auto space-y-2">
                  <Button
                    variant="action"
                    fullWidth
                    onClick={() => navigate(`/trainer/manager?campaignId=${campaign.id}`)}
                  >
                    View Character Sheet
                  </Button>
                  <Button
                    variant="danger"
                    fullWidth
                    onClick={(e) => { e.stopPropagation(); handleLeaveCampaign(campaign.id); }}
                  >
                    <Trash2 size={16} /> Leave Campaign
                  </Button>
                </div>
              </Card>
            ))}

            {/* Join Campaign Card */}
            <Card variant="ghost" className="flex flex-col items-center justify-center text-center min-h-[14.375rem] border border-[var(--border-subtle)]/80 relative p-6" elevation={1}>
              <form onSubmit={handleJoinCampaign} className="w-full space-y-4">
                <Input
                  type="text"
                  value={joinCampaignId}
                  onChange={(e) => setJoinCampaignId(e.target.value)}
                  placeholder="Campaign ID to Join"
                  className="text-center font-mono"
                  required
                />
                <Button
                  type="submit"
                  variant="secondary"
                  fullWidth
                >
                  <LogIn size={18} /> Join Campaign
                </Button>
              </form>
            </Card>
          </div>
        </section>

      </main>

      <Modal isOpen={!!promptModal} onClose={() => { setPromptModal(null); setPromptValue(''); }} title={promptModal?.title}>
        <div className="space-y-4">
          <Input
            autoFocus
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            placeholder={promptModal?.placeholder}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                promptModal?.onSubmit(promptValue);
                setPromptModal(null);
                setPromptValue('');
              }
            }}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => { setPromptModal(null); setPromptValue(''); }}>Cancel</Button>
            <Button variant="primary" onClick={() => {
              promptModal?.onSubmit(promptValue);
              setPromptModal(null);
              setPromptValue('');
            }}>
              Confirm
            </Button>
          </div>
        </div>
      </Modal>

      {selectedSettingsCampaign && (
        <Modal
          isOpen={!!selectedSettingsCampaign}
          onClose={() => setSelectedSettingsCampaign(null)}
          title="Campaign Settings"
        >
          <div className="space-y-6">
            <div>
              <Typography variant="label" className="mb-2 block">Campaign Name</Typography>
              <Input
                value={settingsCampaignName}
                onChange={(e) => setSettingsCampaignName(e.target.value)}
                placeholder="Campaign Name"
                fullWidth
              />
            </div>

            <div>
              <Typography variant="label" className="mb-3 block">Player Permissions</Typography>
              <div className="flex items-center gap-3 bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)]">
                <input
                  type="checkbox"
                  id="canOrganizeBox"
                  checked={settingsPermissions.canOrganizeBox}
                  onChange={(e) => setSettingsPermissions({ ...settingsPermissions, canOrganizeBox: e.target.checked })}
                />
                <label htmlFor="canOrganizeBox" className="text-sm font-bold text-[var(--text-core)] cursor-pointer select-none">
                  Allow players to organize PC boxes
                </label>
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 flex flex-col gap-3">
              <Button
                variant="danger"
                fullWidth
                onClick={() => {
                  handleDeleteCampaign(selectedSettingsCampaign);
                  setSelectedSettingsCampaign(null);
                }}
                className="py-3"
              >
                <Trash2 size={16} /> Delete Campaign
              </Button>

              <div className="flex justify-end gap-2 mt-2">
                <Button variant="ghost" onClick={() => setSelectedSettingsCampaign(null)}>Cancel</Button>
                <Button variant="primary" onClick={handleSaveCampaignSettings}>Save Settings</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {confirmModal && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal(null)}
          title={confirmModal.title}
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          isDangerous={confirmModal.isDangerous}
        />
      )}

      {alertModal && (
        <AlertModal
          isOpen={alertModal.isOpen}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          message={alertModal.message}
        />
      )}

    </div>
  );
};

export default Home;