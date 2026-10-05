import { useState, useEffect } from 'react';
import { Search, Plus, Edit3, Trash2 } from 'lucide-react';
import PokemonEditor from './PokemonEditor';
import { getCustomList, deleteCustom } from '../../../firebase/db';
import { clearCustomPokemonCache } from '../../../utils/pokeApi';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { Badge } from '../../../components/atoms/Badge';
import { ConfirmModal } from '../../../components/atoms/ConfirmModal';
import { Input } from '../../../components/atoms/Input';
import { TYPE_COLORS } from '../../../utils/constants';

export default function BestiaryDashboard({ campaignId }: { campaignId: string }) {
  const [view, setView] = useState<'list' | 'editor'>('list');
  const [editingPokemon, setEditingPokemon] = useState<any | null>(null);
  const [customPokemon, setCustomPokemon] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [pokemonToDelete, setPokemonToDelete] = useState<any | null>(null);

  const fetchPokemon = async () => {
    try {
      const list = await getCustomList(campaignId, 'pokemon');
      setCustomPokemon(list);
    } catch (err) {
      console.error("Failed to fetch custom pokemon list", err);
    }
  };

  useEffect(() => {
    if (campaignId) {
      fetchPokemon();
    }
  }, [campaignId]);

  const handleDeleteClick = (pokemon: any) => {
    setPokemonToDelete(pokemon);
    setIsDeleting(true);
  };

  const handleConfirmDelete = async () => {
    if (pokemonToDelete && campaignId) {
      try {
        await deleteCustom(campaignId, 'pokemon', pokemonToDelete.id);
        clearCustomPokemonCache(campaignId);
        fetchPokemon();
      } catch (err) {
        console.error("Failed to delete custom pokemon", err);
      }
    }
  };

  const getBST = (pkm: any): number => {
    if (!pkm?.base_stats) return 300;
    return Object.values(pkm.base_stats).reduce((a: any, b: any) => Number(a) + Number(b), 0) as number;
  };

  const getCatchDC = (pkm: any) => {
    const aBase = (1 / 3) * (pkm.catch_rate || 45);
    const baseFourthRoot = Math.pow(aBase / 255, 0.25);
    return Math.max(2, 21 - Math.round(20 * baseFourthRoot));
  };

  const filteredPokemon = customPokemon.filter(p => 
    p.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.types?.some((t: string) => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  if (view === 'editor') {
    return (
      <PokemonEditor 
        campaignId={campaignId} 
        initialPokemon={editingPokemon} 
        onClose={() => {
          setView('list');
          setEditingPokemon(null);
          fetchPokemon();
        }} 
      />
    );
  }

  return (
    <div className="mt-4 animate-in fade-in duration-300">
      <div className="max-w-7xl mx-auto pb-12 px-4">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8 border-b border-[var(--border-subtle)] pb-6">
          <div>
            <Typography variant="h1" className="flex items-center gap-2">
              🧬 Homebrew Bestiary
            </Typography>
            <Typography variant="body" color="subtle" className="mt-1">
              Create, edit, and moderate your campaign's custom tabletop Pokémon species.
            </Typography>
          </div>
          <Button 
            variant="primary" 
            onClick={() => {
              setEditingPokemon(null);
              setView('editor');
            }} 
            className="flex items-center gap-2 px-5 py-2.5 shadow-lg shrink-0"
          >
            <Plus size={18} />
            Create Custom Pokémon
          </Button>
        </header>

        {/* Search / Filters */}
        <div className="flex gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-subtle)]" size={18} />
            <Input
              type="text"
              placeholder="Search custom species by name or type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11"
            />
          </div>
        </div>

        {/* Custom Pokemon Catalog Grid */}
        {filteredPokemon.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPokemon.map((pkm) => {
              const bstVal = getBST(pkm);
              const dcVal = getCatchDC(pkm);
              const gridSpeed = pkm.tabletop_mechanics?.grid_movement || 30;
              const size = pkm.tabletop_mechanics?.size_class || 'Medium';

              return (
                <Card key={pkm.id} 
                  variant="panel" 
                  padding="none" 
                  className="overflow-hidden hover:border-[var(--color-primary)]/50 transition-all duration-300 hover:shadow-lg group flex flex-col justify-between" elevation={1}>
                  <div>
                    {/* Visual Banner */}
                    <div className="h-28 bg-[var(--bg-surface)] relative border-b border-[var(--border-subtle)] flex justify-center pt-4">
                      <div className="absolute inset-0 pattern-dots opacity-5 text-white"></div>
                      <div className="absolute -bottom-8 w-20 h-20 bg-[var(--bg-panel)] rounded-full border-4 border-[var(--border-subtle)] flex items-center justify-center overflow-hidden z-10 shadow-md group-hover:border-[var(--color-primary)]/40 transition-colors">
                        {pkm.sprite_url ? (
                          <img src={pkm.sprite_url} 
                            alt={pkm.name} 
                            className="w-14 h-14 rendering-pixelated object-contain transform scale-125" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
                        ) : (
                          <Typography component="span" className="text-xl font-bold opacity-30">?</Typography>
                        )}
                      </div>
                    </div>

                    <div className="pt-10 pb-4 px-5 text-center">
                      <Typography variant="h3" className="capitalize truncate font-black tracking-wide text-lg">
                        {pkm.name || 'Unnamed Species'}
                      </Typography>
                      
                      {/* Types */}
                      <div className="flex justify-center gap-1.5 mt-2 mb-4 flex-wrap">
                        {pkm.types?.map((t: string) => (
                          <Badge 
                            key={t} 
                            variant="type" 
                            color={TYPE_COLORS[t.toLowerCase()]}
                          >
                            {t}
                          </Badge>
                        ))}
                        {(!pkm.types || pkm.types.length === 0) && (
                          <Typography variant="caption" color="subtle" className="italic">No Types</Typography>
                        )}
                      </div>

                      {/* Stat Grid */}
                      <div className="grid grid-cols-2 gap-3 text-left bg-black/15 shadow-inner p-3.5 rounded-xl border border-[var(--border-subtle)]">
                        <div>
                          <Typography variant="caption" color="subtle" className="block text-[10px] font-bold tracking-wider uppercase opacity-75">BST Total</Typography>
                          <Typography variant="body" className={`font-mono font-bold text-sm ${bstVal > 600 ? 'text-[var(--color-status-brn)]' : 'text-[var(--text-core)]'}`}>{bstVal}</Typography>
                        </div>
                        <div>
                          <Typography variant="caption" color="subtle" className="block text-[10px] font-bold tracking-wider uppercase opacity-75">Catch DC</Typography>
                          <Typography variant="body" className="font-mono font-bold text-sm text-yellow-400">{dcVal}</Typography>
                        </div>
                        <div>
                          <Typography variant="caption" color="subtle" className="block text-[10px] font-bold tracking-wider uppercase opacity-75">Grid Speed</Typography>
                          <Typography variant="body" className="font-mono font-bold text-sm text-cyan-400">{gridSpeed}ft</Typography>
                        </div>
                        <div>
                          <Typography variant="caption" color="subtle" className="block text-[10px] font-bold tracking-wider uppercase opacity-75">Size Class</Typography>
                          <Typography variant="body" className="font-mono font-bold text-sm text-[var(--color-success)]">{size}</Typography>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 p-4 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]">
                    <Button variant="ghost" 
                      onClick={() => {
                        setEditingPokemon(pkm);
                        setView('editor');
                      }} 
                      className="flex-1 flex items-center justify-center gap-2 py-2 hover:bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-lg text-sm transition-colors p-3">
                      <Edit3 size={15} />
                      Edit
                    </Button>
                    <Button variant="ghost" 
                      onClick={() => handleDeleteClick(pkm)} 
                      className="flex-1 flex items-center justify-center gap-2 py-2 hover:bg-[var(--color-status-brn)]/10 hover:text-[var(--color-status-brn)] border border-[var(--border-subtle)] hover:border-[var(--color-status-brn)]/30 rounded-lg text-sm text-[var(--text-subtle)] transition-colors p-3">
                      <Trash2 size={15} />
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card variant="panel" padding="lg" className="text-center py-16" elevation={1}>
            <Typography variant="h3" className="mb-2 block">No Homebrew Species Registered</Typography>
            <Typography variant="body" color="subtle" className="mb-6 block max-w-md mx-auto">
              Your campaign bestiary is currently empty. Click below to create your very first homebrew species or clone an official Pokémon using the generator wizard!
            </Typography>
            <Button 
              variant="primary" 
              onClick={() => {
                setEditingPokemon(null);
                setView('editor');
              }}
              className="mx-auto"
            >
              <Plus size={18} className="mr-2" />
              Create Custom Pokémon
            </Button>
          </Card>
        )}
      </div>

      <ConfirmModal
        isOpen={isDeleting}
        onClose={() => {
          setIsDeleting(false);
          setPokemonToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Delete Custom Species"
        message={`Are you sure you want to permanently delete the custom species ${pokemonToDelete?.name || ''} from this campaign's bestiary? This action cannot be undone.`}
        confirmText="Delete Species"
        cancelText="Cancel"
        isDangerous={true}
      />
    </div>
  );
}
