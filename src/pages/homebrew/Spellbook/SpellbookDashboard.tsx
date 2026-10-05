import { useState } from 'react';
import MoveForge from './MoveForge';
import TypeForge from './TypeForge';
import AbilityForge from './AbilityForge';
import { Button } from '../../../components/atoms/Button';

export default function SpellbookDashboard({ campaignId }: { campaignId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<'moves' | 'abilities' | 'types'>('moves');

  return (
    <div className="flex flex-col">
      {/* Spellbook Sub-Navigation */}
      <div className="flex justify-center mb-6">
        <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 shadow-inner">
          <Button 
            variant={activeSubTab === 'moves' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('moves')}
            className="px-6 py-2.5"
          >
            Move Forge
          </Button>
          <Button 
            variant={activeSubTab === 'abilities' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('abilities')}
            className="px-6 py-2.5"
          >
            Ability Forge
          </Button>
          <Button 
            variant={activeSubTab === 'types' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('types')}
            className="px-6 py-2.5"
          >
            Type Forge
          </Button>
        </div>
      </div>

      {activeSubTab === 'moves' && <MoveForge campaignId={campaignId} />}
      {activeSubTab === 'abilities' && <AbilityForge campaignId={campaignId} />}
      {activeSubTab === 'types' && <TypeForge campaignId={campaignId} />}
    </div>
  );
}
