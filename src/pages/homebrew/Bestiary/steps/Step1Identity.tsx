import { useState, useEffect } from 'react';
import { Search, Loader2, Plus, X } from 'lucide-react';
import { Card } from '../../../../components/atoms/Card';
import { Typography } from '../../../../components/atoms/Typography';
import { Button } from '../../../../components/atoms/Button';
import { Input } from '../../../../components/atoms/Input';
import { Modal } from '../../../../components/atoms/Modal';
import { Badge } from '../../../../components/atoms/Badge';
import { Checkbox } from '../../../../components/atoms/Checkbox';
import { fetchPokemonList } from '../../../../utils/pokeApi/pokemon';
import AutocompleteInput from '../../../../components/molecules/AutocompleteInput';

const POKEMON_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];

// Species tags rules can test (check_species_tag: Beast Ball, homebrew abilities...): the PS pokedex tags, plus any of the DM's own
const PS_TAGS = [
  { id: 'ultrabeast', label: 'Ultra Beast' },
  { id: 'restrictedlegendary', label: 'Restricted Legendary' },
  { id: 'sublegendary', label: 'Sub-Legendary' },
  { id: 'mythical', label: 'Mythical' },
  { id: 'paradox', label: 'Paradox' },
];

export default function Step1Identity({ pokemon, setPokemon, onClone, isCloning, cloneError }: any) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isTypeModalOpen, setIsTypeModalOpen] = useState(false);
  const [officialSpecies, setOfficialSpecies] = useState<string[]>([]);
  const tags: string[] = pokemon.tags || [];
  const setTags = (next: string[]) => setPokemon({ ...pokemon, tags: [...new Set(next)] });
  const isPsTag = (t: string) => PS_TAGS.some(p => p.id === t);
  const [otherTags, setOtherTags] = useState(() => tags.filter(t => !isPsTag(t)).join(', '));

  useEffect(() => {
    fetchPokemonList(1500)
      .then(list => setOfficialSpecies(list))
      .catch(err => console.error("Failed to load species list", err));
  }, []);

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
    <div className="space-y-8 animate-in fade-in slide-in-from-right-8 duration-300">
      
      <div className="border-b border-[var(--border-subtle)] pb-4">
        <Typography variant="h2">Core Identity</Typography>
        <Typography variant="body" color="subtle" className="text-sm">Define the aesthetics and basic blueprint.</Typography>
      </div>

      {/* The Auto-Cloner */}
      <Card variant="surface" padding="md" className="border border-[var(--color-primary)]/50 flex flex-col sm:flex-row gap-4 items-center" elevation={1}>
        <div className="flex-1">
          <Typography variant="h4" className="text-[var(--color-primary)] mb-1">Clone Official Blueprint</Typography>
          <Typography variant="caption" color="subtle" className="block">Instantly populate the entire 5-step pipeline by searching an official name.</Typography>
        </div>
        <div className="relative w-full sm:w-64 flex">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50 z-10" size={16} />
          <AutocompleteInput
            value={searchQuery}
            onChange={(val) => setSearchQuery(val)}
            onSelect={(val) => {
              setSearchQuery(val);
              onClone(val);
            }}
            placeholder="e.g., Vulpix"
            sourceList={officialSpecies}
            className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg pl-9 pr-16 py-2.5 h-11 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] capitalize"
          />
          <Button 
            variant="primary"
            size="sm"
            onClick={() => onClone(searchQuery)}
            disabled={isCloning}
            className="absolute right-1 top-1 bottom-1 px-3 py-1 text-xs z-10"
          >
            {isCloning ? <Loader2 size={14} className="animate-spin" /> : 'Clone'}
          </Button>
        </div>
      </Card>
      {cloneError && <Typography variant="caption" color="danger" className="-mt-6 block font-bold">{cloneError}</Typography>}

      {/* Main Form */}
      <div className="space-y-6">
        <div>
          <Typography variant="label" className="mb-1 block">Species / Form Name</Typography>
          <Input 
            type="text" 
            value={pokemon.name}
            onChange={(e) => setPokemon({...pokemon, name: e.target.value})}
            className="text-xl font-bold"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <Typography variant="label" className="mb-1 block">Standard Sprite URL</Typography>
            <Input 
              type="text" 
              value={pokemon.sprite_url}
              onChange={(e) => setPokemon({...pokemon, sprite_url: e.target.value})}
              className="font-mono text-sm"
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 flex items-center gap-1 text-[var(--color-hp-med)] block">✨ Shiny Sprite URL</Typography>
            <Input 
              type="text" 
              value={pokemon.shiny_sprite_url}
              onChange={(e) => setPokemon({...pokemon, shiny_sprite_url: e.target.value})}
              className="font-mono text-sm focus:ring-[var(--color-hp-med)]"
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 block">Female Sprite URL (Optional)</Typography>
            <Input 
              type="text" 
              value={pokemon.female_sprite_url || ''}
              onChange={(e) => setPokemon({...pokemon, female_sprite_url: e.target.value})}
              className="font-mono text-sm"
              placeholder="Leave empty to use Standard Sprite"
            />
          </div>
          <div>
            <Typography variant="label" className="mb-1 flex items-center gap-1 text-[var(--color-hp-med)] block">✨ Shiny Female Sprite URL (Optional)</Typography>
            <Input 
              type="text" 
              value={pokemon.shiny_female_sprite_url || ''}
              onChange={(e) => setPokemon({...pokemon, shiny_female_sprite_url: e.target.value})}
              className="font-mono text-sm focus:ring-[var(--color-hp-med)]"
              placeholder="Leave empty to use Shiny Sprite"
            />
          </div>
        </div>

        <div>
          <Typography variant="label" className="mb-2 block">Typing</Typography>
          <div className="flex gap-2 flex-wrap">
            {pokemon.types.map((type: string) => (
              <Badge key={type} variant="type" className="px-3 py-1.5 text-sm flex items-center gap-2 shadow-sm">
                {type}
                <Button 
                  variant="ghost"
                  onClick={() => handleRemoveType(type)}
                  className="opacity-50 hover:opacity-100 hover:text-[var(--color-hp-low)] focus:outline-none ml-1 !p-0 !min-w-0 !h-auto !bg-transparent"
                >
                  <X size={14} />
                </Button>
              </Badge>
            ))}
            {pokemon.types.length < 3 && (
              <Button 
                variant="ghost"
                size="sm"
                onClick={() => setIsTypeModalOpen(true)}
                className="border-2 border-dashed border-[var(--border-subtle)]"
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
              <label key={tag.id} className="flex items-center gap-1 min-h-[44px]">
                <Checkbox checked={tags.includes(tag.id)} inputProps={{ 'aria-label': tag.label }}
                  onChange={(e) => setTags(e.target.checked ? [...tags, tag.id] : tags.filter(t => t !== tag.id))} />
                <Typography component="span">{tag.label}</Typography>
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
          <Typography variant="caption" color="subtle" className="block mt-1">
            Rules test these with "Species Has a Tag" (the Beast Ball's x5 needs Ultra Beast).
          </Typography>
        </div>
      </div>

      <Modal isOpen={isTypeModalOpen} onClose={() => setIsTypeModalOpen(false)} title="Select Type" maxWidth="md">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {POKEMON_TYPES.map(type => {
            const isSelected = pokemon.types.includes(type);
            return (
              <Button
                key={type}
                variant={isSelected ? 'ghost' : 'action'}
                onClick={() => handleAddType(type)}
                disabled={isSelected}
                className="py-3"
              >
                {type}
              </Button>
            );
          })}
        </div>
        <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] text-center">
          <Typography variant="caption" color="subtle" className="block">
            Custom types created in the <strong>Type Forge</strong> will automatically appear here.
          </Typography>
        </div>
      </Modal>

    </div>
  );
}
