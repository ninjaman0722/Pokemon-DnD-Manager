import { useState } from 'react';
import ConditionClinic from './ConditionClinic';
import TrainerSkillTree from './TrainerSkillTree';
import { Button } from '../../../atoms/Button';

export default function RulebookDashboard() {
  const [activeSubTab, setActiveSubTab] = useState<'conditions' | 'skills'>('conditions');

  return (
    <div className="flex flex-col">
      {/* Rulebook Sub-Navigation */}
      <div className="flex justify-center mb-6">
        <div className="flex bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg p-1 shadow-inner">
          <Button 
            variant={activeSubTab === 'conditions' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setActiveSubTab('conditions')}
            className={`px-6 py-2 ${activeSubTab === 'conditions' ? '!bg-[var(--color-hp-low)] !shadow-[0_0_15px_var(--color-hp-low)] !border-[var(--color-hp-low)]' : ''}`}
          >
            Condition Clinic
          </Button>
          <Button 
            variant={activeSubTab === 'skills' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setActiveSubTab('skills')}
            className="px-6 py-2"
          >
            Trainer Skill Tree
          </Button>
        </div>
      </div>

      {activeSubTab === 'conditions' && <ConditionClinic />}
      {activeSubTab === 'skills' && <TrainerSkillTree />}
    </div>
  );
}
