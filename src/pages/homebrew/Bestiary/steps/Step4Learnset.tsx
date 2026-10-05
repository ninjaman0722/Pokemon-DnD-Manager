import { useState, useEffect } from 'react';
import { BookOpen, Plus, Trash2, ShieldAlert, X } from 'lucide-react';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { NumberInput } from '../../../../components/atoms/NumberInput';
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

  const handleAddAbility = () => {
    const cleanAbility = newAbility.replace(/\s*\[Homebrew\]$/i, '').trim();
    if (cleanAbility && !pokemon.abilities.includes(cleanAbility)) {
      setPokemon({ ...pokemon, abilities: [...pokemon.abilities, cleanAbility] });
      setNewAbility('');
    }
  };

  const handleRemoveAbility = (ability: string) => {
    setPokemon({ ...pokemon, abilities: pokemon.abilities.filter((a: string) => a !== ability) });
  };

  const handleAddLevelMove = () => {
    const cleanMove = newLevelMove.replace(/\s*\[Homebrew\]$/i, '').trim();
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
    <div className="space-y-8 animate-in fade-in slide-in-from-right-8 duration-300">

      <div className="border-b border-[var(--border-subtle)] pb-4">
        <Typography variant="h2" className="flex items-center gap-2">
          <BookOpen size={24} className="text-[var(--color-primary)]" />
          The Spellbook
        </Typography>
        <Typography variant="body" color="subtle" className="text-sm">Define what passive perks this species has, and what moves it can learn.</Typography>
      </div>

      {/* ABILITIES */}
      <Card variant="panel" padding="md" elevation={1}>
        <Typography variant="h4" className="mb-4 block">Possible Abilities</Typography>

        <div className="flex gap-2 mb-4">
          <div className="flex-1">
            <AutocompleteInput
              value={newAbility}
              onChange={setNewAbility}
              onSelect={(val) => {
                const cleanAbility = val.replace(/\s*\[Homebrew\]$/i, '').trim();
                if (cleanAbility && !pokemon.abilities.includes(cleanAbility)) {
                  setPokemon({ ...pokemon, abilities: [...pokemon.abilities, cleanAbility] });
                  setNewAbility('');
                }
              }}
              placeholder="Search or type ability..."
              sourceList={allOfficialAbilities}
              className="w-full bg-[var(--bg-surface)] shadow-[var(--shadow-card)] border-2 border-[var(--border-subtle)] rounded-xl py-3 px-4 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all font-medium capitalize"
            />
          </div>
          <Button variant="primary" onClick={handleAddAbility} className="px-6 py-3">
            Add
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {pokemon.abilities.map((ability: string, idx: number) => (
            <div key={idx} className="bg-[var(--bg-surface)] shadow-inner border border-[var(--border-subtle)] pl-4 pr-2 py-2 rounded-full flex items-center gap-2">
              <Typography variant="body" className="capitalize font-semibold">{ability.replace(/-/g, ' ')}</Typography>
              <Button
                variant="ghost"
                onClick={() => handleRemoveAbility(ability)}
                className="opacity-50 hover:text-[var(--color-hp-low)] hover:opacity-100 hover:bg-[var(--bg-panel)] !p-1 rounded-full transition-colors !min-w-0 !h-auto !bg-transparent"
              >
                <X size={16} />
              </Button>
            </div>
          ))}
          {pokemon.abilities.length === 0 && (
            <Typography variant="caption" color="subtle" className="italic py-2 block">No abilities defined. The VTT will not display ability options for this species.</Typography>
          )}
        </div>
      </Card>

      {/* LEARNSETS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* Level Up Moves */}
        <Card variant="panel" padding="md" className="lg:col-span-2 flex flex-col h-[60dvh]" elevation={1}>
          <Typography variant="h4" className="mb-1 block">Level-Up Learnset</Typography>
          <Typography variant="caption" color="subtle" className="mb-4 block">Moves unlocked automatically as the Pokémon gains experience.</Typography>

          <div className="flex gap-2 mb-4">
            <div className="w-24 relative flex items-center bg-[var(--bg-surface)] shadow-inner border-2 border-[var(--border-subtle)] rounded-xl px-2 focus-within:border-[var(--color-primary)]">
              <Typography variant="caption" className="opacity-50 text-xs font-bold mr-1 !text-[var(--text-core)]">Lv.</Typography>
              <NumberInput
                min={1} max={100}
                value={newLevelLevel}
                onChange={val => setNewLevelLevel(val || 1)}
                compact
                className="!bg-transparent !border-none !shadow-none !p-1 focus:!ring-0 font-mono text-center"
              />
            </div>
            <div className="flex-1">
              <AutocompleteInput
                value={newLevelMove}
                onChange={setNewLevelMove}
                onSelect={(val) => {
                  const cleanMove = val.replace(/\s*\[Homebrew\]$/i, '').trim();
                  if (cleanMove) {
                    const newList = [...pokemon.learnset.levelUp, { level: newLevelLevel, name: cleanMove }].sort((a, b) => a.level - b.level);
                    setPokemon({ ...pokemon, learnset: { ...pokemon.learnset, levelUp: newList } });
                    setNewLevelMove('');
                  }
                }}
                placeholder="Search move..."
                sourceList={allOfficialMoves}
                className="w-full bg-[var(--bg-surface)] shadow-[var(--shadow-card)] border-2 border-[var(--border-subtle)] rounded-xl py-3 px-4 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all font-medium capitalize"
              />
            </div>
            <Button variant="action" onClick={handleAddLevelMove} className="px-4 py-3">
              <Plus size={20} />
            </Button>
          </div>

          <div className="flex-grow overflow-y-auto custom-scrollbar pr-2 space-y-1">
            {pokemon.learnset.levelUp.map((m: any, idx: number) => (
              <div key={`${m.level}-${m.name}-${idx}`} className="flex justify-between items-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-4 py-3 rounded-lg group hover:border-[var(--color-primary)] transition-colors">
                <div className="flex items-center gap-3">
                  <Typography variant="caption" className="w-12 text-xs font-mono font-bold text-[var(--color-primary)] bg-[var(--color-primary)]/20 px-1 py-1 rounded text-center block">L.{m.level}</Typography>
                  <Typography variant="body" className="capitalize font-bold">{m.name.replace(/-/g, ' ')}</Typography>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => handleRemoveLearnsetMove('levelUp', idx)}
                  className="opacity-0 group-hover:opacity-50 hover:!opacity-100 hover:text-[var(--color-hp-low)] transition-all !p-0 !min-w-0 !h-auto !bg-transparent"
                >
                  <Trash2 size={18} />
                </Button>
              </div>
            ))}
            {pokemon.learnset.levelUp.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center opacity-50 italic space-y-2">
                <ShieldAlert size={24} className="opacity-50" />
                <Typography variant="body" className="block text-center">No level-up moves. Did you clone a base species?</Typography>
              </div>
            )}
          </div>
        </Card>

        {/* TMs and Egg Moves */}
        <div className="flex flex-col gap-6 h-[60dvh]">

          <Card variant="panel" padding="md" className="flex-1 flex flex-col" elevation={1}>
            <Typography variant="label" className="mb-3 flex justify-between items-center block">
              Compatible TMs
              <strong className="bg-[var(--bg-surface)] text-[var(--text-core)] border border-[var(--border-subtle)] text-xs px-2 py-0.5 rounded-full inline-block">{pokemon.learnset.machine.length}</strong>
            </Typography>
            <div className="flex gap-2 mb-3">
              <div className="flex-1">
                <AutocompleteInput
                  value={newTmMove} onChange={setNewTmMove}
                  onSelect={(val) => handleAddCategoryMove('machine', val, setNewTmMove)}
                  placeholder="Add TM..." sourceList={allOfficialMoves}
                  className="w-full bg-[var(--bg-surface)] shadow-inner border border-[var(--border-subtle)] rounded py-1.5 px-3 text-[var(--text-core)] text-xs focus:outline-none focus:border-[var(--color-primary)] capitalize"
                />
              </div>
            </div>
            <div className="flex-grow overflow-y-auto custom-scrollbar space-y-1">
              {pokemon.learnset.machine.map((m: string, idx: number) => (
                <div key={idx} className="flex justify-between items-center text-xs bg-[var(--bg-surface)] px-2 py-1.5 rounded group">
                  <Typography variant="body" className="capitalize text-xs !mb-0">{m.replace(/-/g, ' ')}</Typography>
                  <Button
                    variant="ghost"
                    onClick={() => handleRemoveLearnsetMove('machine', idx)}
                    className="opacity-50 hover:opacity-100 hover:text-[var(--color-hp-low)] !p-0 !min-w-0 !h-auto !bg-transparent"
                  >
                    <X size={12} />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card variant="panel" padding="md" className="flex-1 flex flex-col" elevation={1}>
            <Typography variant="label" className="mb-3 flex justify-between items-center block">
              Egg Moves
              <strong className="bg-[var(--bg-surface)] text-[var(--text-core)] border border-[var(--border-subtle)] text-xs px-2 py-0.5 rounded-full inline-block">{pokemon.learnset.egg.length}</strong>
            </Typography>
            <div className="flex gap-2 mb-3">
              <div className="flex-1">
                <AutocompleteInput
                  value={newEggMove} onChange={setNewEggMove}
                  onSelect={(val) => handleAddCategoryMove('egg', val, setNewEggMove)}
                  placeholder="Add Egg Move..." sourceList={allOfficialMoves}
                  className="w-full bg-[var(--bg-surface)] shadow-inner border border-[var(--border-subtle)] rounded py-1.5 px-3 text-[var(--text-core)] text-xs focus:outline-none focus:border-[var(--color-primary)] capitalize"
                />
              </div>
            </div>
            <div className="flex-grow overflow-y-auto custom-scrollbar space-y-1">
              {pokemon.learnset.egg.map((m: string, idx: number) => (
                <div key={idx} className="flex justify-between items-center text-xs bg-[var(--bg-surface)] px-2 py-1.5 rounded group">
                  <Typography variant="body" className="capitalize text-xs !mb-0">{m.replace(/-/g, ' ')}</Typography>
                  <Button
                    variant="ghost"
                    onClick={() => handleRemoveLearnsetMove('egg', idx)}
                    className="opacity-50 hover:opacity-100 hover:text-[var(--color-hp-low)] !p-0 !min-w-0 !h-auto !bg-transparent"
                  >
                    <X size={12} />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

        </div>

      </div>
    </div>
  );
}
