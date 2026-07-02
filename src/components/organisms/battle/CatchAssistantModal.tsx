import React from 'react';
import { Modal } from '../../atoms/Modal';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Sprite } from '../../atoms/PokemonSprite';
import { calculateCatchDC } from '../../../engine/CatchMechanics';
import type { Combatant } from '../PokemonCombatCard';

interface CatchAssistantModalProps {
  isOpen: boolean;
  activeCatch: Combatant | null;
  onClose: () => void;
  selectedBall: string;
  setSelectedBall: (ball: string) => void;
  selectedCapturer: string;
  setSelectedCapturer: (capturer: string) => void;
  combatants: Combatant[];
  handleCaptureSuccess: (activeCatch: Combatant, selectedCapturer: string) => void;
}

export const CatchAssistantModal: React.FC<CatchAssistantModalProps> = ({
  isOpen,
  activeCatch,
  onClose,
  selectedBall,
  setSelectedBall,
  selectedCapturer,
  setSelectedCapturer,
  combatants,
  handleCaptureSuccess,
}) => {
  if (!activeCatch) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title={
        <Typography variant="h3" as="h2">
          🔴 Tabletop Catching Assistant: <span className="text-red-400 font-bold">{activeCatch.name}</span>
        </Typography>
      }
    >
      <div className="space-y-6">
        <div className="flex gap-6 items-center bg-[var(--bg-surface)] p-4 rounded-xl border border-[var(--border-subtle)]">
          <Sprite url={activeCatch.sprite_url} name={activeCatch.name} isShiny={activeCatch.is_shiny} gender={activeCatch.gender as any} sprites={activeCatch.sprites} size="lg" />
          <div className="flex-grow flex-1 space-y-1">
            <Typography variant="h4" className="capitalize font-bold text-xl">{activeCatch.name} (Lv. {activeCatch.level})</Typography>
            <div className="flex gap-4 text-xs font-mono opacity-80">
              <span>HP: {activeCatch.current_hp}/{activeCatch.max_hp} ({Math.round((activeCatch.current_hp/activeCatch.max_hp)*100)}%)</span>
              <span>Status: {activeCatch.status_conditions?.[0]?.type || 'None'}</span>
            </div>
          </div>
        </div>

        {/* Calculations Panel */}
        <div className="grid grid-cols-2 gap-4 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)] p-4 relative text-center">
          <div className="text-right border-r border-[var(--border-subtle)] pr-4 space-y-1 text-sm">
            <Typography variant="caption" color="subtle">Base Catch DC</Typography>
            <Typography variant="caption" color="subtle">HP Modifier</Typography>
            <Typography variant="caption" color="subtle">Status Modifier</Typography>
            <Typography variant="caption" color="subtle">Ball Modifier</Typography>
          </div>
          <div className="text-left pl-0 space-y-1 font-mono text-sm">
            <Typography variant="body" className="font-bold">{activeCatch.tabletop_mechanics?.catch_dc_base ?? 15}</Typography>
            <Typography variant="body" className={`font-bold ${((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? 'text-green-400' : 'text-[var(--text-core)]'}`}>
              {((activeCatch.current_hp/activeCatch.max_hp)*100) <= 5 ? '-8 (Critical HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 25 ? '-5 (Low HP)' : ((activeCatch.current_hp/activeCatch.max_hp)*100) <= 50 ? '-2 (Half HP)' : '+0'}
            </Typography>
            <Typography variant="body" className={`font-bold ${activeCatch.status_conditions?.length ? 'text-green-400' : 'text-[var(--text-core)]'}`}>
              {activeCatch.status_conditions?.length 
                ? ['asleep', 'frozen'].includes(activeCatch.status_conditions[0].type.toLowerCase()) ? '-5 (Sleep/Freeze)' : '-2 (Status)'
                : '+0'}
            </Typography>
            <Typography variant="body" className="font-bold text-green-400">
              {selectedBall === 'great-ball' ? '-2 (Great Ball)' : selectedBall === 'ultra-ball' ? '-4 (Ultra Ball)' : selectedBall === 'master-ball' ? 'Auto-Catch' : '+0'}
            </Typography>
          </div>
        </div>

        {/* Selector inputs */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Typography variant="label" className="mb-1 block font-bold text-xs">Select Pokeball</Typography>
            <Select
              value={selectedBall}
              onChange={(e) => setSelectedBall(e.target.value)}
              className="font-bold text-sm w-full"
            >
              <option value="poke-ball" className="bg-[var(--bg-panel)] font-sans">🔴 Poké Ball (1.0x)</option>
              <option value="great-ball" className="bg-[var(--bg-panel)] font-sans text-blue-400">🔵 Great Ball (-2 DC)</option>
              <option value="ultra-ball" className="bg-[var(--bg-panel)] font-sans text-yellow-400">🟡 Ultra Ball (-4 DC)</option>
              <option value="master-ball" className="bg-[var(--bg-panel)] font-sans text-purple-400">🟣 Master Ball (Auto-Catch)</option>
            </Select>
          </div>
          <div>
            <Typography variant="label" className="mb-1 block font-bold text-xs">Select Capturer</Typography>
            <Select
              value={selectedCapturer}
              onChange={(e) => setSelectedCapturer(e.target.value)}
              className="font-bold text-sm w-full"
            >
              <option value="" disabled className="bg-[var(--bg-panel)] font-sans text-slate-500">Select Trainer...</option>
              {Array.from(new Set(combatants.filter(c => c.side === 'player').map(c => c.owner_id))).map(ownerId => {
                const cb = combatants.find(c => c.owner_id === ownerId);
                return (
                  <option key={ownerId} value={ownerId} className="bg-[var(--bg-panel)] font-sans">
                    🧑 {cb?.original_trainer || 'Trainer'} ({cb?.name || 'Party'})
                  </option>
                );
              })}
            </Select>
          </div>
        </div>

        {/* Target DC Display */}
        <div className="border-t border-[var(--border-subtle)] pt-6 text-center">
          {selectedBall === 'master-ball' ? (
            <Typography variant="h2" className="text-purple-400 font-extrabold uppercase animate-pulse">Guaranteed Auto-Catch! 🌟</Typography>
          ) : (
            <Typography variant="h2" className="text-cyan-400 font-black">
              🎲 ROLL TARGET: Roll a {Math.max(1, calculateCatchDC(activeCatch, (30 - (activeCatch.tabletop_mechanics?.catch_dc_base ?? 15)) * 10) + (selectedBall === 'great-ball' ? -2 : selectedBall === 'ultra-ball' ? -4 : 0))}+ to catch!
            </Typography>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-4 pt-4 border-t border-[var(--border-subtle)]">
          <Button variant="action" onClick={onClose} className="flex-1 py-4 text-lg">
            Cancel
          </Button>
          <Button 
            variant="primary" 
            disabled={!selectedCapturer}
            onClick={() => handleCaptureSuccess(activeCatch, selectedCapturer)} 
            className="flex-1 py-4 text-lg font-bold bg-gradient-to-r from-red-600 via-orange-500 to-red-600 border-none relative overflow-hidden group shadow-lg shadow-red-900/20 disabled:opacity-50"
          >
            <span className="relative z-10 flex items-center justify-center gap-2 text-white">
              Capture Success
            </span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
