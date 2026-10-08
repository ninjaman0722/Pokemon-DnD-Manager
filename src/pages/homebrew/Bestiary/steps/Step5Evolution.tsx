import { useState, useEffect } from 'react';
import { Layers, Plus, X, GitCommit, Settings2, Trash2, ArrowUpCircle } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { Input } from '../../../../components/atoms/Input';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Select } from '../../../../components/atoms/Select';
import { fetchPokemonList, fetchItemList, fetchMoveList } from '../../../../utils/pokeApi';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';

export default function Step5Evolution({ pokemon, setPokemon, campaignId }: any) {
  
  const [allItemsList, setAllItemsList] = useState<string[]>([]);
  const [allMovesList, setAllMovesList] = useState<string[]>([]);
  const [allSpeciesList, setAllSpeciesList] = useState<string[]>([]);

  useEffect(() => {
    fetchItemList(2000, campaignId)
      .then(list => setAllItemsList(list))
      .catch(err => console.error("Failed to fetch item list", err));

    fetchMoveList(1000, campaignId)
      .then(list => setAllMovesList(list))
      .catch(err => console.error("Failed to fetch move list", err));

    fetchPokemonList(1500, campaignId)
      .then(list => setAllSpeciesList(list))
      .catch(err => console.error("Failed to fetch pokemon list", err));
  }, [campaignId]);

  const POKEMON_TYPES = [
    'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
    'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
  ];
  
  const transforms: any[] = pokemon.transformations || [];
  const setTransforms = (list: any[]) => setPokemon({ ...pokemon, transformations: list });
  const updateTransform = (idx: number, patch: Record<string, any>) => setTransforms(transforms.map((t, i) => (i === idx ? { ...t, ...patch } : t)));

  const addEvolutionPath = () => {
    setPokemon({
      ...pokemon,
      evolutions: [
        ...pokemon.evolutions,
        {
          target_species: '',
          conditions: [] // Biological requirements, not rule builder events
        }
      ]
    });
  };

  const updateEvolutionPath = (index: number, field: string, value: any) => {
    const newEvos = [...pokemon.evolutions];
    newEvos[index][field] = value;
    setPokemon({...pokemon, evolutions: newEvos});
  };

  const removeEvolutionPath = (index: number) => {
    setPokemon({
      ...pokemon,
      evolutions: pokemon.evolutions.filter((_: any, i: number) => i !== index)
    });
  };

  // Dedicated Static Condition Builder for Evolutions
  const addCondition = (evoIndex: number) => {
    const newEvos = [...pokemon.evolutions];
    newEvos[evoIndex].conditions.push({ type: 'min_level', value: 16 });
    setPokemon({...pokemon, evolutions: newEvos});
  };

  const updateCondition = (evoIndex: number, condIndex: number, field: string, value: any) => {
    const newEvos = [...pokemon.evolutions];
    newEvos[evoIndex].conditions[condIndex][field] = value;
    setPokemon({...pokemon, evolutions: newEvos});
  };

  const removeCondition = (evoIndex: number, condIndex: number) => {
    const newEvos = [...pokemon.evolutions];
    newEvos[evoIndex].conditions = newEvos[evoIndex].conditions.filter((_: any, i: number) => i !== condIndex);
    setPokemon({...pokemon, evolutions: newEvos});
  };

  const EVOLUTION_CONDITIONS = [
    { type: 'min_level', label: 'Minimum Level' },
    { type: 'item', label: 'Use Item (Evolution Stone)' },
    { type: 'held_item', label: 'Holding Item (while leveling)' },
    { type: 'time_of_day', label: 'Time of Day' },
    { type: 'known_move', label: 'Knows Specific Move' },
    { type: 'known_move_type', label: 'Knows Move of Type' },
    { type: 'location', label: 'Specific Location' },
    { type: 'min_happiness', label: 'Minimum Friendship (0-255)' },
    { type: 'needs_overworld_rain', label: 'Needs Rain' },
    { type: 'party_species', label: 'Specific Species in Party' },
    { type: 'party_type', label: 'Specific Type in Party' },
    { type: 'trade_species', label: 'Trade for Specific Species' },
    { type: 'gender', label: 'Specific Gender' }
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-8 duration-300 h-full flex flex-col">
      
      <div className="border-b border-[var(--border-subtle)] pb-4 shrink-0">
        <Typography variant="h2" className="flex items-center gap-2">
          <Layers size={24} className="text-[var(--color-primary)]"/>
          Evolutions & Forms
        </Typography>
        <Typography variant="body" color="subtle" className="text-sm">Design branching evolution requirements and alternate forms.</Typography>
      </div>

      <div className="flex-grow overflow-y-auto custom-scrollbar pr-2 space-y-8 pb-8">
        
        {/* PRE-EVOLUTION PARENT */}
        <div className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-5 rounded-xl space-y-4">
          <div>
            <Typography variant="h3" className="flex items-center gap-2">
              <ArrowUpCircle size={20} className="text-[var(--color-primary)]" /> Pre-Evolution Parent
            </Typography>
            <Typography variant="caption" color="subtle" className="mt-1 block">
              Identify the pre-evolution stage of this Pokémon. This is automatically cloned from official data or can be defined manually.
            </Typography>
          </div>

          <div className="flex gap-4 items-center flex-grow relative">
            <div className="flex-grow">
              <AutocompleteInput 
                value={pokemon.pre_evolution || ''}
                onChange={(val) => setPokemon({ ...pokemon, pre_evolution: val })}
                onSelect={(val) => setPokemon({ ...pokemon, pre_evolution: val })}
                placeholder="Pre-Evolution Species Name (e.g., Charmander)"
                sourceList={allSpeciesList}
                className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] font-bold capitalize"
              />
            </div>
            {pokemon.pre_evolution && (
              <Button variant="ghost"
                onClick={() => setPokemon({ ...pokemon, pre_evolution: '' })}
                className="text-[var(--color-hp-low)] hover:bg-[var(--color-hp-low)]/10 px-3 py-2 rounded-lg border border-[var(--color-hp-low)]/30 flex items-center gap-1 text-sm transition-all p-3">
                <X size={16} /> Clear Parent
              </Button>
            )}
          </div>
        </div>

        {/* EVOLUTION MATRIX */}
        <div>
          <div className="flex justify-between items-end mb-4">
            <div>
              <Typography variant="h3" className="flex items-center gap-2">
                <GitCommit size={20} className="text-[var(--color-hp-high)]" /> Evolution Paths
              </Typography>
              <Typography variant="caption" color="subtle" className="mt-1 block">Define the biological requirements for this Pokémon to change into another species.</Typography>
            </div>
            <Button variant="action" size="sm" onClick={addEvolutionPath}>
              <Plus size={16} /> Add Branch
            </Button>
          </div>

          <div className="space-y-6">
            {pokemon.evolutions.map((evo: any, idx: number) => (
              <Card key={idx} variant="surface" padding="none" className="overflow-hidden relative" elevation={1}>
                <div className="bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] p-4 pr-12 flex items-center gap-4">
                  <Typography variant="label" className="shrink-0 !mb-0">Evolves Into:</Typography>
                  <AutocompleteInput 
                    value={evo.target_species}
                    onChange={(val) => updateEvolutionPath(idx, 'target_species', val)}
                    onSelect={(val) => updateEvolutionPath(idx, 'target_species', val)}
                    placeholder="Target Species Name (e.g., Charizard)"
                    sourceList={allSpeciesList}
                    className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] font-bold capitalize"
                  />
                  <Button 
                    variant="ghost"
                    onClick={() => removeEvolutionPath(idx)}
                    className="absolute right-3 top-4 text-[var(--color-hp-low)] hover:opacity-80 !p-2 transition-colors !min-w-0 !h-auto !bg-transparent"
                  >
                    <X size={20} />
                  </Button>
                </div>
                
                <div className="p-4">
                  <Typography variant="label" className="mb-3 flex items-center gap-2 block text-[var(--color-primary)]">
                    <Settings2 size={14} />
                    Required Conditions
                  </Typography>
                  
                  {/* Dedicated Biological Condition Builder */}
                  <div className="space-y-2 mb-3">
                    {evo.conditions.map((cond: any, condIdx: number) => (
                      <div key={condIdx} className="flex gap-2 items-center bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2 rounded-lg">
                        <Select 
                          value={cond.type}
                          onChange={(e) => updateCondition(idx, condIdx, 'type', e.target.value)}
                          className="flex-1"
                        >
                          {EVOLUTION_CONDITIONS.map(c => <option key={c.type} value={c.type}>{c.label}</option>)}
                        </Select>
                        
                        <div className="flex-1">
                          {/* Render dynamic input based on condition type */}
                          {['min_level', 'min_happiness'].includes(cond.type) && (
                            <NumberInput 
                              value={cond.value}
                              onChange={(val: any) => updateCondition(idx, condIdx, 'value', val || 0)}
                              className="font-mono"
                            />
                          )}
                          
                          {['time_of_day'].includes(cond.type) && (
                            <Select 
                              value={cond.value}
                              onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}
                            >
                              <option value="day">Day</option>
                              <option value="night">Night</option>
                              <option value="dusk">Dusk</option>
                            </Select>
                          )}

                          {['gender'].includes(cond.type) && (
                            <Select 
                              value={cond.value}
                              onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                            </Select>
                          )}

                          {['needs_overworld_rain'].includes(cond.type) && (
                             <Typography variant="caption" className="opacity-50 text-sm italic px-2 !text-[var(--text-core)]">True</Typography>
                          )}

                          {['known_move_type', 'party_type'].includes(cond.type) && (
                            <Select
                              value={cond.value || 'Normal'}
                              onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}
                              className="w-full"
                            >
                              {POKEMON_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                            </Select>
                          )}

                          {['item', 'held_item'].includes(cond.type) && (
                            <AutocompleteInput
                              value={cond.value || ''}
                              onChange={(val) => updateCondition(idx, condIdx, 'value', val)}
                              onSelect={(val) => updateCondition(idx, condIdx, 'value', val)}
                              placeholder="Item Name (e.g. Fire Stone)"
                              sourceList={allItemsList}
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] capitalize"
                            />
                          )}

                          {['known_move'].includes(cond.type) && (
                            <AutocompleteInput
                              value={cond.value || ''}
                              onChange={(val) => updateCondition(idx, condIdx, 'value', val)}
                              onSelect={(val) => updateCondition(idx, condIdx, 'value', val)}
                              placeholder="Move Name (e.g. Rollout)"
                              sourceList={allMovesList}
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] capitalize"
                            />
                          )}

                          {['party_species', 'trade_species'].includes(cond.type) && (
                            <AutocompleteInput
                              value={cond.value || ''}
                              onChange={(val) => updateCondition(idx, condIdx, 'value', val)}
                              onSelect={(val) => updateCondition(idx, condIdx, 'value', val)}
                              placeholder="Species Name (e.g. Remoraid)"
                              sourceList={allSpeciesList}
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] capitalize"
                            />
                          )}

                          {['location'].includes(cond.type) && (
                            <Input
                              type="text"
                              placeholder="Location (e.g. Mount Coronet)"
                              value={cond.value || ''}
                              onChange={(e: any) => updateCondition(idx, condIdx, 'value', e.target.value)}
                              className="capitalize w-full"
                            />
                          )}
                        </div>

                        <Button 
                          variant="ghost"
                          onClick={() => removeCondition(idx, condIdx)}
                          className="opacity-50 hover:opacity-100 hover:text-[var(--color-hp-low)] !p-1 bg-[var(--bg-surface)] rounded border border-[var(--border-subtle)] !min-w-0 !h-auto"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    ))}
                    
                    {evo.conditions.length === 0 && (
                      <Typography variant="caption" color="subtle" className="text-center py-3 italic bg-[var(--bg-panel)]/30 rounded border border-dashed border-[var(--border-subtle)] block">
                        No conditions set. This Pokémon evolves immediately.
                      </Typography>
                    )}
                  </div>

                  <Button 
                    variant="ghost"
                    size="sm"
                    onClick={() => addCondition(idx)}
                    className="text-xs text-[var(--color-primary)] border border-[var(--color-primary)]/50"
                  >
                    <Plus size={14} /> Add Requirement
                  </Button>

                </div>
              </Card>
            ))}

            {pokemon.evolutions.length === 0 && (
              <Card variant="ghost" padding="lg" className="flex flex-col items-center justify-center opacity-50" elevation={1}>
                <GitCommit size={32} className="mb-2 opacity-50" />
                <Typography variant="h4" className="text-sm">No evolution paths defined.</Typography>
                <Typography variant="caption" className="mt-1">This species will not be able to evolve.</Typography>
              </Card>
            )}
          </div>
        </div>

        {/* SPECIAL TRANSFORMATIONS: a Mega Evolution, a once-per-battle signature transformation, or a switch-in Primal-style one */}
        <div className="border-t border-[var(--border-subtle)] pt-8 space-y-4">
          <div className="flex justify-between items-center">
            <Typography variant="h3">Special Transformations</Typography>
            <Button variant="ghost" size="sm" onClick={() => setTransforms([...transforms, { kind: 'mega', label: 'Mega Evolve', into: '', item: '' }])}
              className="text-xs text-[var(--color-primary)] border border-[var(--color-primary)]/50">
              <Plus size={14} /> Add Transformation
            </Button>
          </div>
          <Typography variant="body" color="subtle" className="max-w-xl text-sm">
            The battle form this species can become (create the form as its own species first). Mega Evolution: one per trainer per battle, needs the held item and a Key Stone. Signature: a once-per-battle action toggle with its own name. Primal: happens on switch-in while holding the item. The required item can't be knocked off or Tricked away.
          </Typography>
          {transforms.map((t: any, idx: number) => (
            <Card key={idx} variant="glass" padding="md" className="space-y-2" elevation={1}>
              <div className="flex gap-2 items-center">
                <Select value={t.kind} aria-label="Transformation kind" onChange={(e: any) => updateTransform(idx, { kind: e.target.value, label: e.target.value === 'mega' ? 'Mega Evolve' : e.target.value === 'primal' ? 'Primal Reversion' : (t.label || '') })} className="flex-1">
                  <option value="mega">Mega Evolution</option>
                  <option value="signature">Signature (once per battle)</option>
                  <option value="primal">Primal (on switch-in)</option>
                  <option value="item">Held-item form (from the start, like Zacian-Crowned)</option>
                </Select>
                <Button variant="ghost" size="sm" aria-label="Remove transformation" onClick={() => setTransforms(transforms.filter((_: any, i: number) => i !== idx))}>
                  <Trash2 size={16} />
                </Button>
              </div>
              {t.kind === 'signature' && (
                <Input value={t.label || ''} onChange={(e: any) => updateTransform(idx, { label: e.target.value })} placeholder="Action name (e.g., Ultra Burst)" />
              )}
              <AutocompleteInput value={t.into || ''} onChange={(val) => updateTransform(idx, { into: val })} onSelect={(val) => updateTransform(idx, { into: val })}
                placeholder="Becomes species (e.g., Pyrofox-Mega)" sourceList={allSpeciesList} className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] font-bold capitalize" />
              <AutocompleteInput value={t.item || ''} onChange={(val) => updateTransform(idx, { item: val })} onSelect={(val) => updateTransform(idx, { item: val })}
                placeholder="Required held item (e.g., Pyrofoxite)" sourceList={allItemsList} className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] font-bold capitalize" />
              <AutocompleteInput value={t.move || ''} onChange={(val) => updateTransform(idx, { move: val })} onSelect={(val) => updateTransform(idx, { move: val })}
                placeholder="Required move (optional)" sourceList={allMovesList} className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] font-bold capitalize" />
            </Card>
          ))}
        </div>

      </div>
    </div>
  );
}
