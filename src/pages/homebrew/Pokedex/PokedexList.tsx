import { useState, useEffect } from 'react';
import { Search, Plus, Edit3, Trash2, Info } from 'lucide-react';
import PokemonEditor from './PokemonEditor';
import { getCustomList, deleteCustom, getReferenceSources } from '../../../firebase/db';
import { findReferences, deleteMessage } from '../../../utils/references';
import { clearCustomPokemonCache } from '../../../utils/pokeApi/cache';
import { Card } from '../../../components/atoms/Card';
import { Typography } from '../../../components/atoms/Typography';
import { Button } from '../../../components/atoms/Button';
import { showConfirm } from '../../../store/zustand/useDialogStore';
import { Input } from '../../../components/atoms/Input';
import { TypeBadge } from '../../../components/atoms/TypeBadge';
import { Sprite } from '../../../components/atoms/PokemonSprite';

export default function PokedexList({ campaignId }: { campaignId: string }) {
  const [view, setView] = useState<'list' | 'editor'>('list');
  const [editingPokemon, setEditingPokemon] = useState<any | null>(null);
  const [customPokemon, setCustomPokemon] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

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

  const handleDeleteClick = async (pokemon: any) => {
    if (!campaignId) return;
    const usedBy = findReferences(pokemon.id, await getReferenceSources(campaignId).catch(() => ({ custom: {}, pokemon: [], trainers: [] })));
    const ok = await showConfirm(
      deleteMessage('species', pokemon.name || pokemon.id, usedBy),
      { title: "Delete Custom Species", confirmText: usedBy.length ? "Delete anyway" : "Delete Species", isDangerous: true },
    );
    if (!ok) return;
    try {
      await deleteCustom(campaignId, 'pokemon', pokemon.id);
      clearCustomPokemonCache(campaignId);
      fetchPokemon();
    } catch (err) {
      console.error("Failed to delete custom pokemon", err);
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

  const openEditor = (pkm: any | null) => {
    setEditingPokemon(pkm);
    setView('editor');
  };

  return (
    <div className="mt-4 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div className="min-w-0">
          <Typography component="h2" className="text-section text-[var(--text-core)]">Pokédex</Typography>
          <Typography component="p" className="text-body text-[var(--text-subtle)]">Create, edit, and moderate your campaign's custom Pokémon species.</Typography>
        </div>
        <Button variant="primary" onClick={() => openEditor(null)} className="max-sm:w-full">
          <Plus size={16} />
          Create Custom Pokémon
        </Button>
      </div>

      <div className="mb-4">
        <Input
          startIcon={<Search size={18} />}
          type="text"
          placeholder="Search custom species by name or type..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full"
        />
      </div>

      {filteredPokemon.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {filteredPokemon.map((pkm) => {
            const stats: [string, React.ReactNode][] = [
              ['BST', getBST(pkm)],
              ['Catch DC', getCatchDC(pkm)],
              ['Grid speed', `${pkm.tabletop_mechanics?.grid_movement || 30} ft`],
              ['Size', pkm.tabletop_mechanics?.size_class || 'Medium'],
            ];
            return (
              <Card key={pkm.id} variant="panel" padding="md" className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="size-20 shrink-0 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center p-1">
                    {pkm.sprite_url ? (
                      <Sprite slot="hero" url={pkm.sprite_url} name={pkm.name || 'Unnamed Species'} className="size-full" />
                    ) : (
                      <Typography component="span" className="text-meta text-[var(--text-subtle)]">No sprite</Typography>
                    )}
                  </div>
                  <div className="min-w-0">
                    <Typography component="h3" className="text-card text-[var(--text-core)] capitalize truncate" title={pkm.name}>
                      {pkm.name || 'Unnamed Species'}
                    </Typography>
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {pkm.types?.map((t: string) => (
                        <TypeBadge key={t} type={t} />
                      ))}
                      {(!pkm.types || pkm.types.length === 0) && (
                        <Typography component="span" className="text-meta text-[var(--text-subtle)]">No types</Typography>
                      )}
                    </div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 p-3 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  {stats.map(([label, value]) => (
                    <div key={label}>
                      <Typography component="dt" className="text-label uppercase text-[var(--text-subtle)]">{label}</Typography>
                      <Typography component="dd" className="text-body font-semibold tabular-nums text-[var(--text-core)]">{value}</Typography>
                    </div>
                  ))}
                </dl>

                <div className="flex gap-2 mt-auto">
                  <Button variant="action" onClick={() => openEditor(pkm)} className="flex-1">
                    <Edit3 size={16} />
                    Edit
                  </Button>
                  <Button variant="danger" onClick={() => handleDeleteClick(pkm)} className="flex-1">
                    <Trash2 size={16} />
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card variant="panel" padding="lg" className="flex flex-col items-start gap-3">
          <div className="flex gap-2 items-start">
            <Info size={20} className="text-[var(--text-subtle)] shrink-0 mt-0.5" />
            <Typography component="p" className="text-body text-[var(--text-subtle)]">
              {searchQuery ? 'No custom species match that search.' : 'No homebrew species yet. Create one from scratch or clone an official Pokémon in the editor.'}
            </Typography>
          </div>
          {!searchQuery && (
            <Button variant="action" onClick={() => openEditor(null)}>
              <Plus size={16} />
              Create Custom Pokémon
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
