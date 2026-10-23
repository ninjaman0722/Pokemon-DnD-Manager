import { useState, useEffect } from 'react';
import { Info, Plus, X, Trash2 } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { Input } from '../../../../components/atoms/Input';
import { NumberInput } from '../../../../components/atoms/NumberInput';
import { Select } from '../../../../components/atoms/Select';
import { fetchPokemonList } from '../../../../utils/pokeApi/pokemon';
import { getCachedCustomPokemonList } from '../../../../utils/pokeApi/cache';
import { speciesLinkProblem } from '../../../../utils/speciesLinks';
import { fetchItemList } from '../../../../utils/pokeApi/items';
import { fetchMoveList } from '../../../../utils/pokeApi/moves';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';
import { FormSection } from '../../../../components/molecules/FormSection';
import { StepHeader } from './StepHeader';

export default function Step5Evolution({ pokemon, setPokemon, campaignId }: any) {
  
  const [allItemsList, setAllItemsList] = useState<string[]>([]);
  const [allMovesList, setAllMovesList] = useState<string[]>([]);
  const [allSpeciesList, setAllSpeciesList] = useState<string[]>([]);
  const [customDocs, setCustomDocs] = useState<any[]>([]);
  const [preEvoError, setPreEvoError] = useState('');
  // no self, no A -> B -> A (the evolution tree recurses through pre_evolution)
  const pickPreEvolution = (id: string) => {
    const problem = speciesLinkProblem(pokemon.id || '', id, 'pre_evolution', customDocs);
    setPreEvoError(problem);
    if (!problem) setPokemon({ ...pokemon, pre_evolution: id });
  };
  // Evolution conditions that name an item, a move or a species pick it from a list
  const autocompleteFor = (type: string) =>
    ['item', 'held_item'].includes(type) ? { placeholder: 'Item Name (e.g. Fire Stone)', list: allItemsList }
      : type === 'known_move' ? { placeholder: 'Move Name (e.g. Rollout)', list: allMovesList }
      : ['party_species', 'trade_species'].includes(type) ? { placeholder: 'Species Name (e.g. Remoraid)', list: allSpeciesList }
      : null;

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
    if (campaignId) getCachedCustomPokemonList(campaignId).then(setCustomDocs).catch(() => setCustomDocs([]));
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
    <div className="space-y-6 h-full flex flex-col">
      <StepHeader title="Evolutions and forms" description="Branching evolution requirements and alternate forms." />

      <div className="flex-grow overflow-y-auto custom-scrollbar pr-1 pb-4">
        <FormSection title="Pre-evolution" description="The stage this Pokémon evolves from. Cloning fills it in; you can also set it by hand.">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex-grow">
              <AutocompleteInput 
                value={pokemon.pre_evolution || ''}
                onSelect={pickPreEvolution}
                placeholder="Pre-Evolution Species Name (e.g., Charmander)"
                sourceList={allSpeciesList}
                className="w-full capitalize"
              />
            </div>
            {pokemon.pre_evolution && (
              <Button variant="danger"
                onClick={() => { setPreEvoError(''); setPokemon({ ...pokemon, pre_evolution: '' }); }}>
                <X size={16} /> Clear parent
              </Button>
            )}
          </div>
          {preEvoError && <Typography component="p" role="alert" className="mt-1 text-meta font-semibold text-[var(--color-danger)]">{preEvoError}</Typography>}
        </FormSection>

        <FormSection
          title="Evolution paths"
          description="What this Pokémon needs to change into another species."
          actions={<Button variant="action" size="sm" onClick={addEvolutionPath}><Plus size={16} /> Add branch</Button>}
        >
          <div className="space-y-4">
            {pokemon.evolutions.map((evo: any, idx: number) => (
              <Card key={idx} variant="well" padding="none" className="overflow-hidden">
                <div className="border-b border-[var(--border-subtle)] p-3 flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <Typography variant="label" className="shrink-0">Evolves Into</Typography>
                  <div className="flex-1 min-w-0">
                  <AutocompleteInput 
                    value={evo.target_species}
                    onSelect={(val) => updateEvolutionPath(idx, 'target_species', val)}
                    placeholder="Target Species Name (e.g., Charizard)"
                    sourceList={allSpeciesList}
                    className="w-full capitalize"
                  />
                  </div>
                  <Button aria-label="Remove evolution path"
                    variant="ghost"
                    onClick={() => removeEvolutionPath(idx)}
                    className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]"
                  >
                    <X size={18} />
                  </Button>
                </div>

                <div className="p-3">
                  <Typography variant="label" className="mb-2 block">Required Conditions</Typography>
                  
                  {/* Dedicated Biological Condition Builder */}
                  <div className="space-y-2 mb-3">
                    {evo.conditions.map((cond: any, condIdx: number) => (
                      <div key={condIdx} className="flex flex-wrap sm:flex-nowrap gap-2 items-center bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-2 rounded-control">
                        <Select 
                          value={cond.type}
                          onChange={(e) => updateCondition(idx, condIdx, 'type', e.target.value)}
                          className="flex-1 min-w-[10rem]"
                          aria-label="Condition"
                        >
                          {EVOLUTION_CONDITIONS.map(c => <option key={c.type} value={c.type}>{c.label}</option>)}
                        </Select>
                        
                        <div className="flex-1 min-w-[10rem]">
                          {/* Render dynamic input based on condition type */}
                          {['min_level', 'min_happiness'].includes(cond.type) && (
                            <NumberInput 
                              value={cond.value}
                              onChange={(val: any) => updateCondition(idx, condIdx, 'value', val || 0)}
                              className="tabular-nums"
                              aria-label="Value"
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
                             <Typography component="span" className="text-body text-[var(--text-subtle)] px-2">True</Typography>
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

                          {autocompleteFor(cond.type) && (
                            <AutocompleteInput
                              value={cond.value || ''}
                              onChange={(val) => updateCondition(idx, condIdx, 'value', val)}
                              onSelect={(val) => updateCondition(idx, condIdx, 'value', val)}
                              placeholder={autocompleteFor(cond.type)!.placeholder}
                              sourceList={autocompleteFor(cond.type)!.list}
                              className="w-full capitalize"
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

                        <Button aria-label="Remove condition" 
                          variant="ghost"
                          onClick={() => removeCondition(idx, condIdx)}
                          className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    ))}
                    
                    {evo.conditions.length === 0 && (
                      <Typography component="p" className="text-meta text-[var(--text-subtle)] py-2">
                        No conditions set. This Pokémon evolves immediately.
                      </Typography>
                    )}
                  </div>

                  <Button 
                    variant="ghost"
                    size="sm"
                    onClick={() => addCondition(idx)}
                  >
                    <Plus size={14} /> Add requirement
                  </Button>

                </div>
              </Card>
            ))}

            {pokemon.evolutions.length === 0 && (
              <Card variant="well" padding="md" className="flex gap-2 items-start">
                <Info size={16} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
                <Typography component="p" className="text-body text-[var(--text-subtle)]">No evolution paths. This species won't evolve.</Typography>
              </Card>
            )}
          </div>
        </FormSection>

        {/* SPECIAL TRANSFORMATIONS: a Mega Evolution, a once-per-battle signature transformation, or a switch-in Primal-style one */}
        <FormSection
          title="Special transformations"
          actions={<Button variant="action" size="sm" onClick={() => setTransforms([...transforms, { kind: 'mega', label: 'Mega Evolve', into: '', item: '' }])}><Plus size={16} /> Add transformation</Button>}
        >
          <div className="space-y-3">
          <Typography component="p" className="max-w-2xl text-meta text-[var(--text-subtle)]">
            The battle form this species can become (create the form as its own species first). Mega Evolution: one per trainer per battle, needs the held item and a Key Stone. Signature: a once-per-battle action toggle with its own name. Primal: happens on switch-in while holding the item. The required item can't be knocked off or Tricked away.
          </Typography>
          {transforms.map((t: any, idx: number) => (
            <Card key={idx} variant="well" padding="md" className="space-y-2">
              <div className="flex gap-2 items-center">
                <Select value={t.kind} aria-label="Transformation kind" onChange={(e: any) => updateTransform(idx, { kind: e.target.value, label: e.target.value === 'mega' ? 'Mega Evolve' : e.target.value === 'primal' ? 'Primal Reversion' : (t.label || '') })} className="flex-1">
                  <option value="mega">Mega Evolution</option>
                  <option value="signature">Signature (once per battle)</option>
                  <option value="primal">Primal (on switch-in)</option>
                  <option value="item">Held-item form (from the start, like Zacian-Crowned)</option>
                </Select>
                <Button variant="ghost" aria-label="Remove transformation" className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]" onClick={() => setTransforms(transforms.filter((_: any, i: number) => i !== idx))}>
                  <Trash2 size={16} />
                </Button>
              </div>
              {t.kind === 'signature' && (
                <Input value={t.label || ''} onChange={(e: any) => updateTransform(idx, { label: e.target.value })} placeholder="Action name (e.g., Ultra Burst)" />
              )}
              <AutocompleteInput value={t.into || ''} onSelect={(val) => updateTransform(idx, { into: val })}
                placeholder="Becomes species (e.g., Pyrofox-Mega)" sourceList={allSpeciesList} className="w-full capitalize" />
              <AutocompleteInput value={t.item || ''} onSelect={(val) => updateTransform(idx, { item: val })}
                placeholder="Required held item (e.g., Pyrofoxite)" sourceList={allItemsList} className="w-full capitalize" />
              <AutocompleteInput value={t.move || ''} onSelect={(val) => updateTransform(idx, { move: val })}
                placeholder="Required move (optional)" sourceList={allMovesList} className="w-full capitalize" />
            </Card>
          ))}
          </div>
        </FormSection>
      </div>
    </div>
  );
}
