import { useState, useEffect } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { Input } from '../../../../components/atoms/Input';
import { Modal } from '../../../../components/atoms/Modal';
import { Checkbox } from '../../../../components/atoms/Checkbox';
import { fetchPokemonList } from '../../../../utils/pokeApi/pokemon';
import { getCachedCustomPokemonList } from '../../../../utils/pokeApi/cache';
import { speciesLinkProblem } from '../../../../utils/speciesLinks';
import { displayName, isHomebrewId } from '../../../../utils/slug';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';
import { TypeBadge } from '../../../../components/atoms/TypeBadge';
import { StepHeader } from './StepHeader';
import { useTypeOptions } from '../../../../hooks/useTypeOptions';

// Species tags rules can test (check_species_tag: Beast Ball, homebrew abilities...): the PS pokedex tags, plus any of the DM's own
const PS_TAGS = [
  { id: 'ultrabeast', label: 'Ultra Beast' },
  { id: 'restrictedlegendary', label: 'Restricted Legendary' },
  { id: 'sublegendary', label: 'Sub-Legendary' },
  { id: 'mythical', label: 'Mythical' },
  { id: 'paradox', label: 'Paradox' },
];

export default function Step1Identity({ pokemon, setPokemon, onClone, isCloning, cloneError, campaignId }: any) {
  const [searchQuery, setSearchQuery] = useState('');
  const typeOptions = useTypeOptions(campaignId);
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  // species ids: the campaign's homebrew first, then PokéAPI's (the clone list is the official part)
  const [allSpecies, setAllSpecies] = useState<string[]>([]);
  const [customDocs, setCustomDocs] = useState<any[]>([]);
  const [baseError, setBaseError] = useState('');
  const officialSpecies = allSpecies.filter(id => !isHomebrewId(id));
  const tags: string[] = pokemon.tags || [];
  const setTags = (next: string[]) => setPokemon({ ...pokemon, tags: [...new Set(next)] });
  const isPsTag = (t: string) => PS_TAGS.some(p => p.id === t);
  const [otherTags, setOtherTags] = useState(() => tags.filter(t => !isPsTag(t)).join(', '));

  useEffect(() => {
    fetchPokemonList(1500, campaignId)
      .then(list => setAllSpecies(list))
      .catch(err => console.error("Failed to load species list", err));
    if (campaignId) getCachedCustomPokemonList(campaignId).then(setCustomDocs).catch(() => setCustomDocs([]));
  }, [campaignId]);

  // TARGET.md §1: a form is a species row whose base_species_id is its base (official or homebrew)
  const pickBase = (id: string) => {
    const problem = speciesLinkProblem(pokemon.id || '', id, 'base_species_id', customDocs);
    setBaseError(problem);
    if (!problem) setPokemon({ ...pokemon, base_species_id: id });
  };

  const handleRemoveType = (typeToRemove: string) => {
    setPokemon({ ...pokemon, types: pokemon.types.filter((t: string) => t !== typeToRemove) });
  };

  const handleAddType = (typeToAdd: string) => {
    if (pokemon.types.length < 3 && !pokemon.types.includes(typeToAdd)) {
      setPokemon({ ...pokemon, types: [...pokemon.types, typeToAdd] });
    }
    setIsTypeModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <StepHeader title="Core identity" description="Name, sprites, typing and tags." />

      {/* The Auto-Cloner */}
      <Card variant="well" padding="md" className="flex flex-col sm:flex-row gap-4 sm:items-center">
        <div className="flex-1">
          <Typography component="h3" className="text-card text-[var(--text-core)]">Clone an official Pokémon</Typography>
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">Fills all five steps from an official species.</Typography>
        </div>
        <div className="w-full sm:w-80 flex gap-2 items-center">
          <div className="flex-1 min-w-0">
          <AutocompleteInput
            value={searchQuery}
            onChange={(val) => setSearchQuery(val)}
            onSelect={(val) => {
              setSearchQuery(val);
              onClone(val);
            }}
            placeholder="e.g., Vulpix"
            sourceList={officialSpecies}
            className="w-full capitalize"
          />
          </div>
          <Button 
            variant="action"
            onClick={() => onClone(searchQuery)}
            disabled={isCloning}
            className="shrink-0"
          >
            {isCloning ? <Loader2 size={14} className="animate-spin" /> : 'Clone'}
          </Button>
        </div>
      </Card>
      {cloneError && <Typography component="p" role="alert" className="-mt-3 text-meta font-semibold text-[var(--color-danger)]">{cloneError}</Typography>}

      {/* Main Form */}
      <div className="space-y-6">
        <div>
          <Typography variant="label" className="mb-1 block">Species / Form Name</Typography>
          <Input 
            type="text" 
            value={pokemon.name}
            onChange={(e) => setPokemon({...pokemon, name: e.target.value})}
            className="font-semibold"
          />
        </div>

        <div>
          <Typography variant="label" className="mb-1 block">Form of (optional)</Typography>
          <div className="flex gap-2 items-center">
            <div className="flex-1 min-w-0">
              <AutocompleteInput
                value={pokemon.base_species_id || ''}
                onSelect={pickBase}
                placeholder="Base species (e.g. Raichu for a regional Raichu)"
                sourceList={allSpecies.filter(id => id !== pokemon.id)}
                className="w-full"
              />
            </div>
            {pokemon.base_species_id && (
              <Button variant="ghost" onClick={() => { setBaseError(''); setPokemon({ ...pokemon, base_species_id: '' }); }}>
                <X size={16} /> Clear
              </Button>
            )}
          </div>
          {baseError && <Typography component="p" role="alert" className="mt-1 text-meta font-semibold text-[var(--color-danger)]">{baseError}</Typography>}
          <Typography component="p" className="mt-1 text-meta text-[var(--text-subtle)]">
            A form (regional, battle, Mega) is its own species with its base linked here. The compendium lists it under its base, rules that include forms count it, and a ban covers only this form.
          </Typography>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <Typography variant="label" className="mb-1 block">Standard Sprite URL</Typography>
            <Input 
              type="text" 
              value={pokemon.sprite_url}
              onChange={(e) => setPokemon({...pokemon, sprite_url: e.target.value})}
              
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Shiny Sprite URL</Typography>
            <Input 
              type="text" 
              value={pokemon.shiny_sprite_url}
              onChange={(e) => setPokemon({...pokemon, shiny_sprite_url: e.target.value})}
              
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Female Sprite URL (Optional)</Typography>
            <Input 
              type="text" 
              value={pokemon.female_sprite_url || ''}
              onChange={(e) => setPokemon({...pokemon, female_sprite_url: e.target.value})}
              
              placeholder="Leave empty to use Standard Sprite"
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Shiny Female Sprite URL (Optional)</Typography>
            <Input 
              type="text" 
              value={pokemon.shiny_female_sprite_url || ''}
              onChange={(e) => setPokemon({...pokemon, shiny_female_sprite_url: e.target.value})}
              
              placeholder="Leave empty to use Shiny Sprite"
            />
          </div>
        </div>

        <div>
          <Typography variant="label" className="mb-2 block">Typing</Typography>
          <div className="flex gap-2 flex-wrap">
            {pokemon.types.map((type: string) => (
              <Typography component="span" key={type} className="inline-flex items-center gap-0.5 pl-2 rounded-control border border-[var(--border-subtle)]">
                <TypeBadge type={type} />
                <Button aria-label={`Remove ${type} type`}
                  variant="ghost"
                  onClick={() => handleRemoveType(type)}
                  className="w-11 min-w-11 h-11 p-0 hover:!text-[var(--color-danger)]"
                >
                  <X size={14} />
                </Button>
              </Typography>
            ))}
            {pokemon.types.length < 3 && (
              <Button 
                variant="action"
                onClick={() => setIsTypeModalOpen(true)}
              >
                <Plus size={16} /> Add Type
              </Button>
            )}
          </div>
        </div>

        <div>
          <Typography variant="label" className="mb-2 block">Species Tags</Typography>
          <div className="flex gap-4 flex-wrap">
            {PS_TAGS.map(tag => (
              <label key={tag.id} className="flex items-center gap-1 min-h-11 cursor-pointer">
                <Checkbox checked={tags.includes(tag.id)} inputProps={{ 'aria-label': tag.label }}
                  onChange={(e) => setTags(e.target.checked ? [...tags, tag.id] : tags.filter(t => t !== tag.id))} />
                <Typography component="span" className="text-body text-[var(--text-core)]">{tag.label}</Typography>
              </label>
            ))}
          </div>
          <Input
            value={otherTags}
            onChange={(e) => {
              setOtherTags(e.target.value);
              setTags([...tags.filter(isPsTag), ...e.target.value.split(',').map(t => t.trim()).filter(Boolean)]);
            }}
            placeholder="Other tags, comma separated (e.g. fossil, starter)"
            aria-label="Other species tags"
            className="mt-2"
          />
          <Typography component="p" className="mt-1 text-meta text-[var(--text-subtle)]">
            Rules test these with "Species Has a Tag" (the Beast Ball's x5 needs Ultra Beast).
          </Typography>
        </div>
      </div>

      <Modal isOpen={isTypeModalOpen} onClose={() => setIsTypeModalOpen(false)} title="Select Type" maxWidth="md">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {typeOptions.all.map(type => {
            const isSelected = pokemon.types.some((t: string) => t.toLowerCase() === type.toLowerCase());
            return (
              <Button
                key={type}
                variant="action"
                aria-label={displayName(type)}
                onClick={() => handleAddType(type)}
                disabled={isSelected}
              >
                <TypeBadge type={type} />
              </Button>
            );
          })}
        </div>
        <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] text-center">
          <Typography component="p" className="text-meta text-[var(--text-subtle)]">
            {typeOptions.custom.length > 0
              ? <>The campaign's own types (from the <strong>Type editor</strong>) come after the official ones.</>
              : <>Make a new type in the <strong>Type editor</strong> and it is listed here.</>}
          </Typography>
        </div>
      </Modal>

    </div>
  );
}
