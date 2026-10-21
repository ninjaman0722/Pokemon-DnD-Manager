import { useState } from 'react';
import MoveForge from './MoveForge';
import TypeForge from './TypeForge';
import AbilityForge from './AbilityForge';
import { Tabs } from '../../../components/molecules/Tabs';

type Sub = 'moves' | 'abilities' | 'types';

/** Sub-sections share the one segmented Tabs (SYSTEM.md §5), like every other mode choice inside a page. */
export default function SpellbookDashboard({ campaignId }: { campaignId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<Sub>('moves');

  return (
    <div className="flex flex-col">
      <Tabs<Sub>
        variant="segmented"
        aria-label="Spellbook sections"
        className="self-start mb-6 max-sm:w-full max-sm:[&>button]:flex-1"
        value={activeSubTab}
        onChange={setActiveSubTab}
        items={[{ value: 'moves', label: 'Move Forge' }, { value: 'abilities', label: 'Ability Forge' }, { value: 'types', label: 'Type Forge' }]}
      />

      {activeSubTab === 'moves' && <MoveForge campaignId={campaignId} />}
      {activeSubTab === 'abilities' && <AbilityForge campaignId={campaignId} />}
      {activeSubTab === 'types' && <TypeForge campaignId={campaignId} />}
    </div>
  );
}
