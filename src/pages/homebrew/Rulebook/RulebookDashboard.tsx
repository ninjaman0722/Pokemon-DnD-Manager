import { useState } from 'react';
import ConditionClinic from './ConditionClinic';
import TrainerSkillTree from './TrainerSkillTree';
import EnvironmentForge from '../EnvironmentForge';
import { Button } from '../../../components/atoms/Button';

export default function RulebookDashboard({ campaignId }: { campaignId: string }) {
  const [activeSubTab, setActiveSubTab] = useState<'conditions' | 'skills' | 'environment'>('conditions');

  return (
    <div className="flex flex-col">
      {/* Rulebook Sub-Navigation */}
      <div className="flex justify-center mb-6">
        <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 shadow-inner">
          <Button 
            variant={activeSubTab === 'conditions' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('conditions')}
            className={`px-6 py-2.5 ${activeSubTab === 'conditions' ? '!bg-[var(--color-hp-low)] !shadow-[var(--shadow-card)] !border-[var(--color-hp-low)]' : ''}`}
          >
            Condition Clinic
          </Button>
          <Button 
            variant={activeSubTab === 'skills' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('skills')}
            className="px-6 py-2.5"
          >
            Trainer Skill Tree
          </Button>
          <Button 
            variant={activeSubTab === 'environment' ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setActiveSubTab('environment')}
            className={`px-6 py-2.5 ${activeSubTab === 'environment' ? '!bg-[var(--color-success)]/50 !shadow-[var(--shadow-card)] !border-[var(--color-success)]' : ''}`}
          >
            Environment Forge
          </Button>
        </div>
      </div>

      {activeSubTab === 'conditions' && <ConditionClinic campaignId={campaignId} />}
      {activeSubTab === 'skills' && <TrainerSkillTree campaignId={campaignId} />}
      {activeSubTab === 'environment' && <EnvironmentForge campaignId={campaignId} />}
    </div>
  );
}
