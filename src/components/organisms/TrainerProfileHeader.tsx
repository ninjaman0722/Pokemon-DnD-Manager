import React from 'react';
import { Edit3 } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { Select } from '../atoms/Select';
import { NumberInput } from '../atoms/NumberInput';
import { Tag } from '../atoms/Tag';
import { Checkbox } from '../atoms/Checkbox';
import { isPlayerTrainer } from '../../utils/trainerRole';
import { Typography } from '../atoms/Typography';
import type { Trainer } from '../../schema';

interface TrainerProfileHeaderProps {
  selectedTrainer: Trainer;
  isEditingProfile: boolean;
  setIsEditingProfile: (val: boolean) => void;
  editForm: { name: string; role: string; money: number; user_id: string };
  setEditForm: React.Dispatch<React.SetStateAction<{ name: string; role: string; money: number; user_id: string }>>;
  handleSaveProfile: () => void;
  rosterView: 'ROSTER' | 'BOX' | 'BAG';
  setRosterView: (view: 'ROSTER' | 'BOX' | 'BAG') => void;
  /** uids of the players who joined the campaign. */
  playerIds?: string[];
  /** NPC trainers: keep the team's damage after a battle instead of healing (TARGET Decision 15). */
  onKeepDamageChange?: (keep: boolean) => void;
}

export const TrainerProfileHeader: React.FC<TrainerProfileHeaderProps> = ({
  selectedTrainer,
  isEditingProfile,
  setIsEditingProfile,
  editForm,
  setEditForm,
  handleSaveProfile,
  rosterView,
  setRosterView,
  playerIds = [],
  onKeepDamageChange
}) => {
  const party = (selectedTrainer.active_party || []).filter(Boolean).length;
  const boxed = (selectedTrainer.pc_boxes || []).reduce((n, b) => n + (b.pokemon || []).filter(Boolean).length, 0);
  const bag = Object.values(selectedTrainer.inventory || {}).filter((i) => (i?.quantity ?? 0) > 0).length;
  const TABS: { view: 'ROSTER' | 'BOX' | 'BAG'; label: string; count?: string }[] = [
    { view: 'ROSTER', label: 'Party', count: `${party}/6` },
    { view: 'BOX', label: 'PC Boxes', count: String(boxed) },
    { view: 'BAG', label: 'Inventory', count: String(bag) },
  ];
  return (
    <div className="border-b border-[var(--border-subtle)] px-4 sm:px-5 pt-4 sm:pt-5 relative">
      
      {isEditingProfile ? (
        <div className="mb-6 space-y-4">
          <div className="flex flex-wrap justify-between items-start gap-3">
            <Typography variant="h3" className="flex items-center gap-2">
              <Edit3 className="text-[var(--color-primary)]" size={24} /> Edit Character Profile
            </Typography>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setIsEditingProfile(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSaveProfile}>
                Save Changes
              </Button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-4">
            <div>
              <Typography variant="label" className="mb-1 block">Trainer Name</Typography>
              <Input 
                type="text" 
                value={editForm.name}
                onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div>
              <Typography variant="label" className="mb-1 block">Role / Title</Typography>
              <Input 
                type="text" 
                value={editForm.role}
                onChange={(e) => setEditForm(prev => ({ ...prev, role: e.target.value }))}
                placeholder="e.g. Ace Trainer"
              />
            </div>
            <div>
              <Typography variant="label" className="mb-1 block">Money (₽)</Typography>
              <NumberInput 
                min={0}
                value={editForm.money}
                onChange={(val) => setEditForm(prev => ({ ...prev, money: val || 0 }))}
                className="tabular-nums"
              />
            </div>
            <div>
              <Typography variant="label" className="mb-1 block">Player Account</Typography>
              {/* firestore.rules only let a player edit a trainer whose user_id is their uid, so link by
                  the uid of a player who joined the campaign (they see their ID in the lobby). */}
              <Select
                aria-label="Player account"
                value={editForm.user_id}
                onChange={(e) => setEditForm(prev => ({ ...prev, user_id: e.target.value }))}
              >
                <option value="">None (NPC)</option>
                {playerIds.map(id => <option key={id} value={id}>Player ID {id}</option>)}
                {editForm.user_id && !playerIds.includes(editForm.user_id) && (
                  <option value={editForm.user_id}>{editForm.user_id} (read-only link)</option>
                )}
              </Select>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 mb-4">
          <Typography component="span" aria-hidden="true" className="flex items-center justify-center size-12 shrink-0 rounded-full bg-[var(--bg-raised)] text-section text-[var(--text-core)]">
            {selectedTrainer.name.charAt(0).toUpperCase()}
          </Typography>
          <div className="min-w-0 flex-1">
            <Typography variant="h2" title={selectedTrainer.name} className="text-title break-words line-clamp-2">{selectedTrainer.name}</Typography>
            <div className="flex flex-wrap items-center gap-1 mt-1">
              <Tag>{selectedTrainer.role || 'No Role'}</Tag>
              <Tag className="tabular-nums">₽ {selectedTrainer.money?.toLocaleString() || 0}</Tag>
            </div>
            {/* NPC teams heal after a battle unless the DM ticks this (a rival in a gauntlet) */}
            {onKeepDamageChange && !isPlayerTrainer(selectedTrainer) && (
              <label className="flex items-center gap-1 mt-1 text-meta text-[var(--text-subtle)] cursor-pointer w-fit">
                <Checkbox
                  aria-label="Keep damage after battle"
                  checked={!!selectedTrainer.keep_damage_after_battle}
                  onChange={(e) => onKeepDamageChange(e.target.checked)}
                />
                Keep damage after battle
              </label>
            )}
          </div>
          <Button variant="action" size="sm" className="shrink-0" onClick={() => setIsEditingProfile(true)}>
            <Edit3 size={16} /> Edit Profile
          </Button>
        </div>
      )}

      <div role="tablist" aria-label="Trainer sections" className="flex gap-1 -mb-px overflow-x-auto scrollbar-none">
        {TABS.map(({ view, label, count }) => (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={rosterView === view}
            onClick={() => setRosterView(view)}
            className={`flex items-center gap-1.5 shrink-0 min-h-11 px-3 border-b-2 text-body font-semibold transition-colors ${rosterView === view
              ? 'border-[var(--color-primary)] text-[var(--text-core)]'
              : 'border-transparent text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
          >
            {label}
            {count !== undefined && <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{count}</Typography>}
          </button>
        ))}
      </div>
    </div>
  );
};
