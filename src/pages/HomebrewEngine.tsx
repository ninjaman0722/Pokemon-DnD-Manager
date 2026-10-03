import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BestiaryDashboard from '../components/templates/homebrew/Bestiary/BestiaryDashboard';
import ArmoryDashboard from '../components/templates/homebrew/Armory/ArmoryDashboard';
import SpellbookDashboard from '../components/templates/homebrew/Spellbook/SpellbookDashboard';
import WorldMapDashboard from '../components/templates/homebrew/WorldMap/WorldMapDashboard';
import RulebookDashboard from '../components/templates/homebrew/Rulebook/RulebookDashboard';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';

const HomebrewEngine: React.FC = () => {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const [activeTab, setActiveTab] = useState<'bestiary' | 'armory' | 'spellbook' | 'world' | 'rulebook'>('bestiary');

  const renderContent = () => {
    switch (activeTab) {
      case 'bestiary':
        return <BestiaryDashboard campaignId={campaignId} />;
      case 'armory':
        return <ArmoryDashboard campaignId={campaignId} />;
      case 'spellbook':
        return <SpellbookDashboard campaignId={campaignId} />;
      case 'world':
        return <WorldMapDashboard />;
      case 'rulebook':
        return <RulebookDashboard />;
      default:
        return (
          <Card variant="panel" padding="lg" className="min-h-[31.25rem] flex flex-col items-center justify-center mt-6" elevation={1}>
            <Typography variant="h2" className="mb-4 capitalize">The {activeTab} Lab</Typography>
            <Typography variant="body" color="subtle" className="italic text-center max-w-lg">
              {activeTab === 'rulebook' && "The Condition Clinic for custom statuses and the Trainer Skill Tree."}
            </Typography>
          </Card>
        );
    }
  };

  return (
    <div className="max-w-7xl mx-auto pt-6 px-4">
      {/* Tab Navigation */}
      <div className="flex space-x-4 mb-2 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto">
        {['bestiary', 'armory', 'spellbook', 'world', 'rulebook'].map((tab) => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            className={`px-4 py-2.5 min-h-[44px] flex items-center justify-center font-bold tracking-widest uppercase text-sm whitespace-nowrap transition-colors ${activeTab === tab ? 'text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]' : 'text-[var(--text-core)] opacity-50 hover:opacity-100'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Lab Content */}
      <div className="w-full">
        {renderContent()}
      </div>
    </div>
  );
};

export default HomebrewEngine;