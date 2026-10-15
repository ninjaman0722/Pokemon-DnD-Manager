import React from 'react';
import { Crown, Shield, Edit3, Star, Box, Backpack } from 'lucide-react';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { Select } from '../atoms/Select';
import { NumberInput } from '../atoms/NumberInput';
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
  playerIds = []
}) => {
  return (
    <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]/50 p-6 relative">
      <div className="absolute top-0 left-0 w-full h-1 bg-[var(--color-primary)]"></div>
      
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
                className="font-mono"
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
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div>
            <Typography variant="h2" className="flex items-center gap-2">
              <Crown className="text-star-400" size={28} />
              {selectedTrainer.name}
            </Typography>
            <div className="flex items-center gap-4 mt-2">
              <Typography variant="body" color="subtle" className="flex items-center gap-1 bg-[var(--bg-surface)] px-3 py-1 rounded-full text-sm border border-[var(--border-subtle)]">
                <Shield size={14} className="text-[var(--color-primary)]" /> {selectedTrainer.role || 'No Role'}
              </Typography>
              <Typography variant="body" color="subtle" className="flex items-center gap-1 bg-[var(--bg-surface)] px-3 py-1 rounded-full text-sm border border-[var(--border-subtle)] font-mono">
                <strong className="text-star-400 font-bold">₽</strong> {selectedTrainer.money?.toLocaleString() || 0}
              </Typography>
            </div>
          </div>
          <Button variant="action" onClick={() => setIsEditingProfile(true)}>
            <Edit3 size={16} /> Edit Profile
          </Button>
        </div>
      )}

      <div className="flex gap-2">
        <button 
          onClick={() => setRosterView('ROSTER')}
          className={`flex-1 sm:flex-none justify-center whitespace-nowrap px-2 sm:px-6 py-2.5 min-h-11 text-xs sm:text-base rounded-t-xl font-bold flex items-center gap-2 border-t border-x transition-all ${rosterView === 'ROSTER' ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] border-[var(--border-subtle)] shadow-inner' : 'text-[var(--text-core)] opacity-70 hover:opacity-100 hover:bg-[var(--bg-surface)]/50 border-transparent'}`}
        >
          <Star size={18} className="hidden sm:block" /> Active Roster
        </button>
        <button 
          onClick={() => setRosterView('BOX')}
          className={`flex-1 sm:flex-none justify-center whitespace-nowrap px-2 sm:px-6 py-2.5 min-h-11 text-xs sm:text-base rounded-t-xl font-bold flex items-center gap-2 border-t border-x transition-all ${rosterView === 'BOX' ? 'bg-[var(--bg-surface)] text-star-400 border-[var(--border-subtle)] shadow-inner' : 'text-[var(--text-core)] opacity-70 hover:opacity-100 hover:bg-[var(--bg-surface)]/50 border-transparent'}`}
        >
          <Box size={18} className="hidden sm:block" /> PC Boxes
        </button>
        <button 
          onClick={() => setRosterView('BAG')}
          className={`flex-1 sm:flex-none justify-center whitespace-nowrap px-2 sm:px-6 py-2.5 min-h-11 text-xs sm:text-base rounded-t-xl font-bold flex items-center gap-2 border-t border-x transition-all ${rosterView === 'BAG' ? 'bg-[var(--bg-surface)] text-[var(--color-success)] border-[var(--border-subtle)] shadow-inner' : 'text-[var(--text-core)] opacity-70 hover:opacity-100 hover:bg-[var(--bg-surface)]/50 border-transparent'}`}
        >
          <Backpack size={18} className="hidden sm:block" /> Inventory
        </button>
      </div>
    </div>
  );
};
