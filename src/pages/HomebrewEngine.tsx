import React from 'react';
import { useSearchParams } from 'react-router-dom';
import PokedexList from './homebrew/Pokedex/PokedexList';
import MoveEditor from './homebrew/MoveEditor';
import AbilityEditor from './homebrew/AbilityEditor';
import ItemEditor from './homebrew/ItemEditor';
import TypeEditor from './homebrew/TypeEditor';
import StatusEditor from './homebrew/StatusEditor';
import FieldEditor from './homebrew/FieldEditor';
import TrainerSkillEditor from './homebrew/TrainerSkillEditor';
import { PageHeader } from '../components/molecules/PageHeader';
import { Tabs } from '../components/molecules/Tabs';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import type { Campaign } from '../schema';
import { HomebrewVisibilityContext } from '../hooks/homebrewVisibilityContext';

type Tab = 'pokedex' | 'moves' | 'abilities' | 'items' | 'types' | 'status' | 'field' | 'trainers';
const TABS: { value: Tab; label: string }[] = [
  { value: 'pokedex', label: 'Pokédex' },
  { value: 'moves', label: 'Moves' },
  { value: 'abilities', label: 'Abilities' },
  { value: 'items', label: 'Items' },
  { value: 'types', label: 'Types' },
  { value: 'status', label: 'Status' },
  { value: 'field', label: 'Field' },
  { value: 'trainers', label: 'Trainers' },
];
const EDITORS: Record<Tab, React.FC<{ campaignId: string }>> = {
  pokedex: PokedexList,
  moves: MoveEditor,
  abilities: AbilityEditor,
  items: ItemEditor,
  types: TypeEditor,
  status: StatusEditor,
  field: FieldEditor,
  trainers: TrainerSkillEditor,
};

/** One flat tab per kind of homebrew; the open tab lives in the URL (?tab=moves) so it can be linked and survives a reload. */
const HomebrewEngine: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') || '';
  const asked = searchParams.get('tab') as Tab | null;
  const activeTab: Tab = asked && Object.hasOwn(EDITORS, asked) ? asked : 'pokedex';
  const setActiveTab = (tab: Tab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };
  const Editor = EDITORS[activeTab];
  // Each editor's player-visibility control reads the campaign's map (TARGET Decision 3)
  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);

  return (
    <div className="max-w-7xl mx-auto pt-6 px-4 md:px-6 pb-12">
      <PageHeader title="Homebrew" description="Custom Pokémon, moves, abilities, items, types, statuses, field effects and trainer skills for this campaign." />
      <Tabs aria-label="Homebrew sections" items={TABS} value={activeTab} onChange={setActiveTab} className="mb-6" />

      <div className="w-full">
        <HomebrewVisibilityContext.Provider value={campaign?.homebrew_visibility || {}}>
          <Editor key={activeTab} campaignId={campaignId} />
        </HomebrewVisibilityContext.Provider>
      </div>
    </div>
  );
};

export default HomebrewEngine;
