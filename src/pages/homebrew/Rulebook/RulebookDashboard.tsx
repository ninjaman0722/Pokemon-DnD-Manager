import { useState } from 'react';
import ConditionClinic from './ConditionClinic';
import TrainerSkillTree from './TrainerSkillTree';
import EnvironmentForge from '../EnvironmentForge';
import { Tabs } from '../../../components/molecules/Tabs';

type Sub = 'conditions' | 'skills' | 'environment';

/** Sub-sections share the one segmented Tabs (SYSTEM.md §5), like every other mode choice inside a page. */
export default function RulebookDashboard({ campaignId }: { campaignId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<Sub>('conditions');

  return (
    <div className="flex flex-col">
      <Tabs<Sub>
        variant="segmented"
        aria-label="Rulebook sections"
        className="self-start mb-6 max-sm:w-full max-sm:[&>button]:flex-1"
        value={activeSubTab}
        onChange={setActiveSubTab}
        items={[{ value: 'conditions', label: 'Condition Clinic' }, { value: 'skills', label: 'Trainer Skill Tree' }, { value: 'environment', label: 'Environment Forge' }]}
      />

      {activeSubTab === 'conditions' && <ConditionClinic campaignId={campaignId} />}
      {activeSubTab === 'skills' && <TrainerSkillTree campaignId={campaignId} />}
      {activeSubTab === 'environment' && <EnvironmentForge campaignId={campaignId} />}
    </div>
  );
}
