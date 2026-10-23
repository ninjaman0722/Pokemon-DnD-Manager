import { useState, useEffect } from 'react';
import { Info, Plus, Trash2, X } from 'lucide-react';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Tag } from '../../../../components/atoms/Tag';
import { FieldGroup } from '../../../../components/molecules/FormSection';
import { StepHeader } from './StepHeader';
import { getCustomList } from '../../../../firebase/db';

export default function Step4Learnset({ pokemon, setPokemon, campaignId }: any) {
  const [newAbility, setNewAbility] = useState('');

  // Learnset inputs
  const [newLevelMove, setNewLevelMove] = useState('');
  const [newLevelLevel, setNewLevelLevel] = useState(1);
  const [newTmMove, setNewTmMove] = useState('');
  const [newEggMove, setNewEggMove] = useState('');

  const [allOfficialMoves, setAllOfficialMoves] = useState<string[]>([]);
  const [allOfficialAbilities, setAllOfficialAbilities] = useState<string[]>([]);

  useEffect(() => {
    const fetchDictionaries = async () => {
      try {
        const [movesRes, abilitiesRes] = await Promise.all([
          fetch('https://pokeapi.co/api/v2/move?limit=1000'),
          fetch('https://pokeapi.co/api/v2/ability?limit=300')
        ]);
        const movesData = await movesRes.json();
        const abilitiesData = await abilitiesRes.json();

        const formatName = (str: string) =>
          str.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

        const officialMoves = movesData.results.map((m: any) => formatName(m.name));
        const officialAbilities = abilitiesData.results.map((a: any) => formatName(a.name));

        let homebrewMoves: string[] = [];
        let homebrewAbilities: string[] = [];

        if (campaignId) {
          const [customMoves, customAbilities] = await Promise.all([
            getCustomList(campaignId, 'moves'),
            getCustomList(campaignId, 'abilities')
          ]);
          homebrewMoves = customMoves.map((m: any) => `${formatName(m.name)} [Homebrew]`);
          homebrewAbilities = customAbilities.map((a: any) => `${formatName(a.name)} [Homebrew]`);
        }

        // Merge and sort alphabetically
        const mergedMoves = [...officialMoves, ...homebrewMoves].sort((a, b) =>
          a.replace(/\s*\[Homebrew\]$/i, '').localeCompare(b.replace(/\s*\[Homebrew\]$/i, ''))
        );
        const mergedAbilities = [...officialAbilities, ...homebrewAbilities].sort((a, b) =>
          a.replace(/\s*\[Homebrew\]$/i, '').localeCompare(b.replace(/\s*\[Homebrew\]$/i, ''))
        );

        setAllOfficialMoves(mergedMoves);
        setAllOfficialAbilities(mergedAbilities);
      } catch (err) {
        console.warn("Failed to fetch dictionaries", err);
      }
    };
    fetchDictionaries();
  }, [campaignId]);

  const handleAddAbility = (value: string = newAbility) => {
    const cleanAbility = value.replace(/\s*\[Homebrew\]$/i, '').trim();
    if (cleanAbility && !pokemon.abilities.includes(cleanAbility)) {
      setPokemon({ ...pokemon, abilities: [...pokemon.abilities, cleanAbility] });
      setNewAbility('');
    }
  };

  const handleRemoveAbility = (ability: string) => {
    setPokemon({ ...pokemon, abilities: pokemon.abilities.filter((a: string) => a !== ability) });
  };

  const handleAddLevelMove = (value: string = newLevelMove) => {
    const cleanMove = value.replace(/\s*\[Homebrew\]$/i, '').trim();
    if (cleanMove) {
      const newList = [...pokemon.learnset.levelUp, { level: newLevelLevel, name: cleanMove }]
        .sort((a, b) => a.level - b.level);

      setPokemon({
        ...pokemon,
        learnset: { ...pokemon.learnset, levelUp: newList }
      });
      setNewLevelMove('');
    }
  };

  const handleAddCategoryMove = (category: string, value: string, setter: Function) => {
    const cleanMove = value.replace(/\s*\[Homebrew\]$/i, '').trim();
    if (cleanMove && !pokemon.learnset[category].includes(cleanMove)) {
      setPokemon({
        ...pokemon,
        learnset: {
          ...pokemon.learnset,
          [category]: [...pokemon.learnset[category], cleanMove].sort()
        }
      });
      setter('');
    }
  };

  /** A learnset category card (TMs, egg moves): its count, an add box and the list */
  const categoryCard = (title: string, category: string, value: string, setValue: (v: string) => void, placeholder: string) => (
    <Card key={category} variant="well" padding="md" className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-baseline gap-2 mb-3">
        <Typography component="h3" className="text-card text-[var(--text-core)]">{title}</Typography>
        <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{pokemon.learnset[category].length}</Typography>
      </div>
      <div className="mb-3">
        <AutocompleteInput
          value={value} onChange={setValue}
          onSelect={(val) => handleAddCategoryMove(category, val, setValue)}
          placeholder={placeholder} sourceList={allOfficialMoves}
          className="w-full capitalize"
        />
      </div>
      <div className="flex-grow overflow-y-auto custom-scrollbar space-y-1">
        {pokemon.learnset[category].map((m: string, idx: number) => (
          <div key={idx} className="flex justify-between items-center gap-2 pl-3 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
            <Typography component="span" className="capitalize text-body text-[var(--text-core)] truncate">{m.replace(/-/g, ' ')}</Typography>
            <Button aria-label={`Remove ${m.replace(/-/g, ' ')}`}
              variant="ghost"
              onClick={() => handleRemoveLearnsetMove(category, idx)}
              className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]"
            >
              <X size={14} />
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );

  const handleRemoveLearnsetMove = (category: string, indexToRemove: number) => {
    setPokemon({
      ...pokemon,
      learnset: {
        ...pokemon.learnset,
        [category]: pokemon.learnset[category].filter((_: any, idx: number) => idx !== indexToRemove)
      }
    });
  };

  return (
    <div className="space-y-6">
      <StepHeader title="Abilities and learnset" description="The abilities this species can have and the moves it can learn." />

      <FieldGroup title="Possible abilities">
        <div className="flex gap-2 mb-3">
          <div className="flex-1">
            <AutocompleteInput
              value={newAbility}
              onChange={setNewAbility}
              onSelect={handleAddAbility}
              placeholder="Search or type ability..."
              sourceList={allOfficialAbilities}
              className="w-full capitalize"
            />
          </div>
          <Button variant="action" onClick={() => handleAddAbility()}>
            Add
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {pokemon.abilities.map((ability: string, idx: number) => (
            <div key={idx} className="flex items-center gap-1 pl-3 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
              <Typography component="span" className="capitalize text-body font-semibold text-[var(--text-core)]">{ability.replace(/-/g, ' ')}</Typography>
              <Button aria-label={`Remove ${ability}`}
                variant="ghost"
                onClick={() => handleRemoveAbility(ability)}
                className="w-11 min-w-11 h-11 p-0 hover:!text-[var(--color-danger)]"
              >
                <X size={14} />
              </Button>
            </div>
          ))}
          {pokemon.abilities.length === 0 && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)] py-2">No abilities yet. Players won't see ability options for this species.</Typography>
          )}
        </div>
      </FieldGroup>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card variant="well" padding="md" className="lg:col-span-2 flex flex-col h-[60dvh]">
          <Typography component="h3" className="text-card text-[var(--text-core)]">Level-up learnset</Typography>
          <Typography component="p" className="text-meta text-[var(--text-subtle)] mb-3">Moves unlocked as the Pokémon gains levels.</Typography>

          <div className="flex gap-2 mb-3">
            <div className="w-24 shrink-0">
              <NumberInput
                min={1} max={100}
                value={newLevelLevel}
                onChange={val => setNewLevelLevel(val || 1)}
                className="tabular-nums text-center"
                aria-label="Level"
              />
            </div>
            <div className="flex-1 min-w-0">
              <AutocompleteInput
                value={newLevelMove}
                onChange={setNewLevelMove}
                onSelect={handleAddLevelMove}
                placeholder="Search move..."
                sourceList={allOfficialMoves}
                className="w-full capitalize"
              />
            </div>
            <Button aria-label="Add level-up move" variant="action" onClick={() => handleAddLevelMove()} className="w-11 min-w-11 h-11 p-0 shrink-0">
              <Plus size={18} />
            </Button>
          </div>

          <div className="flex-grow overflow-y-auto custom-scrollbar pr-1 space-y-1">
            {pokemon.learnset.levelUp.map((m: any, idx: number) => (
              <div key={`${m.level}-${m.name}-${idx}`} className="flex justify-between items-center gap-2 pl-3 rounded-control bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                <div className="flex items-center gap-3 min-w-0">
                  <Tag className="tabular-nums w-14 justify-center">Lv {m.level}</Tag>
                  <Typography component="span" className="capitalize text-body font-semibold text-[var(--text-core)] truncate">{m.name.replace(/-/g, ' ')}</Typography>
                </div>
                <Button aria-label={`Remove ${m.name.replace(/-/g, ' ')}`}
                  variant="ghost"
                  onClick={() => handleRemoveLearnsetMove('levelUp', idx)}
                  className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}
            {pokemon.learnset.levelUp.length === 0 && (
              <div className="flex items-start gap-2 py-2">
                <Info size={16} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
                <Typography component="p" className="text-body text-[var(--text-subtle)]">No level-up moves yet. Cloning an official species fills this in.</Typography>
              </div>
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-4 h-[60dvh]">
          {categoryCard('Compatible TMs', 'machine', newTmMove, setNewTmMove, 'Add TM...')}
          {categoryCard('Egg moves', 'egg', newEggMove, setNewEggMove, 'Add Egg Move...')}
        </div>
      </div>
    </div>
  );
}
