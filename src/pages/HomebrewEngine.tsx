import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BestiaryDashboard from './homebrew/Bestiary/BestiaryDashboard';
import ItemForge from './homebrew/ItemForge';
import SpellbookDashboard from './homebrew/Spellbook/SpellbookDashboard';
import EnvironmentForge from './homebrew/EnvironmentForge';
import RulebookDashboard from './homebrew/Rulebook/RulebookDashboard';
import { PageHeader } from '../components/molecules/PageHeader';
import { Tabs } from '../components/molecules/Tabs';

type Tab = 'bestiary' | 'armory' | 'spellbook' | 'world' | 'rulebook';
const TABS: { value: Tab; label: string }[] = [
  { value: 'bestiary', label: 'Bestiary' },
  { value: 'armory', label: 'Armory' },
  { value: 'spellbook', label: 'Spellbook' },
  { value: 'world', label: 'World' },
  { value: 'rulebook', label: 'Rulebook' },
];

const HomebrewEngine: React.FC = () => {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const [activeTab, setActiveTab] = useState<Tab>('bestiary');

  return (
    <div className="max-w-7xl mx-auto pt-6 px-4 md:px-6 pb-12">
      <PageHeader title="Homebrew" description="Custom Pokémon, items, moves, abilities, types and rules for this campaign." />
      <Tabs aria-label="Homebrew sections" items={TABS} value={activeTab} onChange={setActiveTab} className="mb-6" />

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
