import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BestiaryDashboard from './homebrew/Bestiary/BestiaryDashboard';
import ItemForge from './homebrew/ItemForge';
import SpellbookDashboard from './homebrew/Spellbook/SpellbookDashboard';
import EnvironmentForge from './homebrew/EnvironmentForge';
import RulebookDashboard from './homebrew/Rulebook/RulebookDashboard';

const TABS = ['bestiary', 'armory', 'spellbook', 'world', 'rulebook'] as const;
type Tab = typeof TABS[number];

const HomebrewEngine: React.FC = () => {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const [activeTab, setActiveTab] = useState<Tab>('bestiary');

  return (
    <div className="max-w-7xl mx-auto pt-6 px-4">
      {/* Tab Navigation */}
      <div className="flex space-x-4 mb-2 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto">
        {TABS.map((tab) => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 min-h-[44px] flex items-center justify-center font-bold tracking-widest uppercase text-sm whitespace-nowrap transition-colors ${activeTab === tab ? 'text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Lab Content */}
      <div className="w-full">
        {activeTab === 'bestiary' && <BestiaryDashboard campaignId={campaignId} />}
        {activeTab === 'armory' && <ItemForge campaignId={campaignId} />}
        {activeTab === 'spellbook' && <SpellbookDashboard campaignId={campaignId} />}
        {activeTab === 'world' && <EnvironmentForge campaignId={campaignId} />}
        {activeTab === 'rulebook' && <RulebookDashboard campaignId={campaignId} />}
      </div>
    </div>
  );
};

export default HomebrewEngine;