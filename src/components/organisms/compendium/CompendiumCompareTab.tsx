import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Badge } from '../../atoms/Badge';
import { fetchPokemonData } from '../../../utils/pokeApi';
import { TYPE_COLORS } from '../../../constants/compendium';
import { Trash2 } from 'lucide-react';

interface CompendiumCompareTabProps {
  pokemonList: string[];
  customPokemon: any[];
  blacklist: Record<string, { teamBlocked: boolean; wildBlocked: boolean }>;
  isDM: boolean;
  onSelectType: (type: string) => void;
  campaignId: string;
  compareList: { id: string; name: string; slug: string }[];
  onToggleCompare: (mon: { id: string; name: string; slug: string }) => void;
  setCompareList?: React.Dispatch<React.SetStateAction<{ id: string; name: string; slug: string }[]>>;
}

export const CompendiumCompareTab: React.FC<CompendiumCompareTabProps> = ({
  pokemonList,
  customPokemon,
  blacklist,
  isDM,
  onSelectType,
  campaignId,
  compareList,
  onToggleCompare,
  setCompareList,
}) => {
  const [loadedPokemon, setLoadedPokemon] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Get list of selectable Pokemon based on blacklist & role
  const selectablePokemon = useMemo(() => {
    const combined = [...new Set([...customPokemon.map(p => p.name), ...pokemonList])];
    return combined
      .map(name => {
        const custom = customPokemon.find(p => p.name.toLowerCase() === name.toLowerCase());
        const slug = name.toLowerCase().trim().replace(/\s+/g, '-');
        const isBanned = blacklist[slug]?.teamBlocked || blacklist[slug]?.wildBlocked;
        return {
          name: custom ? custom.name : name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          slug,
          isBanned,
        };
      })
      .filter(p => isDM || !p.isBanned)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [pokemonList, customPokemon, blacklist, isDM]);

  // Load details for all compared Pokemon reactively
  useEffect(() => {
    let isMounted = true;
    const loadAll = async () => {
      if (compareList.length === 0) {
        setLoadedPokemon([]);
        return;
      }
      setLoading(true);
      try {
        const data = await Promise.all(
          compareList.map(async (item) => {
            try {
              const res = await fetchPokemonData(item.slug, 5, campaignId);
              return { ...res, slug: item.slug };
            } catch (e) {
              console.error(e);
              return { name: item.name, slug: item.slug, error: true };
            }
          })
        );
        if (isMounted) {
          setLoadedPokemon(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadAll();
    return () => {
      isMounted = false;
    };
  }, [compareList, campaignId]);

  const getBst = (p: any) => {
    if (!p || !p.base_stats) return 0;
    return Object.values(p.base_stats).reduce((sum: number, v: any) => sum + (v || 0), 0) as number;
  };

  // Compute maximum values across compared Pokemon
  const maxStats = useMemo(() => {
    if (loadedPokemon.length === 0) return {} as any;
    const statsList = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];
    const maxVals: Record<string, number> = {};
    statsList.forEach(s => {
      maxVals[s] = Math.max(...loadedPokemon.map(p => p?.base_stats?.[s] || 0));
    });
    maxVals['bst'] = Math.max(...loadedPokemon.map(p => getBst(p)));
    return maxVals;
  }, [loadedPokemon]);

  const handleSlotChange = (idx: number, slug: string) => {
    if (!slug) {
      // Remove slot at index
      if (setCompareList) {
        setCompareList(prev => prev.filter((_, i) => i !== idx));
      } else {
        const target = compareList[idx];
        if (target) onToggleCompare(target);
      }
      return;
    }

    const selected = selectablePokemon.find(p => p.slug === slug);
    if (selected) {
      const custom = customPokemon.find(p => p.name.toLowerCase() === selected.name.toLowerCase());
      const id = custom ? (custom.id || custom.name.toLowerCase()) : selected.slug;

      const newMon = { id, name: selected.name, slug: selected.slug };

      if (setCompareList) {
        setCompareList(prev => {
          const updated = [...prev];
          if (idx < prev.length) {
            updated[idx] = newMon;
          } else {
            updated.push(newMon);
          }
          return updated;
        });
      }
    }
  };

  const handleSwapSlots = () => {
    if (setCompareList) {
      setCompareList(prev => {
        const next = [...prev];
        while (next.length < 2) {
          next.push({ id: '', name: '', slug: '' });
        }
        const temp = next[0];
        next[0] = next[1];
        next[1] = temp;
        return next;
      });
    }
  };

  const handleClearAll = () => {
    if (setCompareList) {
      setCompareList([]);
    } else {
      compareList.forEach(mon => onToggleCompare(mon));
    }
  };

  return (
    <div className="space-y-6">
      <Card variant="panel" padding="lg" elevation={1}>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border-subtle)] pb-4 mb-6">
          <div>
            <Typography variant="h2" className="font-extrabold text-xl md:text-2xl">
              Compare Deck
            </Typography>
            <Typography variant="body" color="subtle" className="text-xs mt-1">
              Select up to 4 Pokémon side-by-side to review their stats, types, and biology matrix.
            </Typography>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={handleSwapSlots} className="border border-[var(--border-subtle)] min-h-[44px] px-4">
              Swap
            </Button>
            {compareList.length > 0 && (
              <Button variant="ghost" onClick={handleClearAll} className="text-red-500 border border-red-500/20 hover:bg-red-500/10 min-h-[44px] px-4">
                <Trash2 size={16} className="mr-2" /> Reset
              </Button>
            )}
          </div>
        </div>

        {/* Dropdown Selectors for the 4 slots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[...Array(4)].map((_, idx) => {
            const currentSlug = compareList[idx]?.slug || '';
            return (
              <div key={idx} className="space-y-1">
                <Typography variant="label" className="text-xs font-black uppercase opacity-60">Slot {idx + 1}</Typography>
                <Select 
                  native 
                  value={currentSlug} 
                  onChange={(e) => handleSlotChange(idx, e.target.value)}
                  className="min-h-[44px]"
                >
                  <option value="">-- Empty Slot --</option>
                  {selectablePokemon.map(p => (
                    <option key={p.slug} value={p.slug}>{p.name}</option>
                  ))}
                </Select>
              </div>
            );
          })}
        </div>

        {loading ? (
          <div className="h-64 flex items-center justify-center flex-col gap-3">
            <div className="w-10 h-10 rounded-full border-4 border-[var(--color-primary)] border-t-transparent animate-spin" />
            <Typography variant="body" color="subtle" className="animate-pulse">Loading comparison matrix...</Typography>
          </div>
        ) : loadedPokemon.length === 0 ? (
          <div className="text-center py-20 bg-black/10 rounded-3xl border border-[var(--border-subtle)]">
            <Typography variant="body" color="subtle" className="italic mb-2">No Pokémon selected for comparison.</Typography>
            <Typography variant="caption" color="subtle">Use the dropdowns above or go to the Pokedex tab to choose Pokémon to compare.</Typography>
          </div>
        ) : (
          <div className="overflow-x-auto pb-4 scrollbar-thin">
            <table className="w-full border-collapse text-left min-w-[43.75rem]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-black/15">
                  <th className="p-4 w-40"><Typography variant="label" className="!mb-0">Matrix Attribute</Typography></th>
                  {[...Array(4)].map((_, idx) => {
                    const p = loadedPokemon[idx];
                    if (!p) {
                      return <th key={idx} className="p-4 opacity-30 text-center"><Typography variant="body" color="subtle" className="italic">Empty Slot</Typography></th>;
                    }
                    if (p.error) {
                      return <th key={idx} className="p-4 text-red-400 text-center"><Typography component="span">Failed to load data</Typography></th>;
                    }
                    return (
                      <th key={idx} className="p-4 text-center border-l border-[var(--border-subtle)] w-48">
                        <div className="flex flex-col items-center gap-2">
                          <div className="w-14 h-14 rounded-full bg-black/10 flex items-center justify-center border border-[var(--border-subtle)] overflow-hidden">
                            <img 
                              src={p.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${p.id}.png`} 
                              alt={p.name} 
                              className="w-11 h-11 object-contain"
                              style={{ imageRendering: 'pixelated' }}
                              onError={(e) => {
                                (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png';
                              }}
                            />
                          </div>
                          <Typography variant="h3" className="font-extrabold text-sm capitalize truncate max-w-[11.25rem]">{p.name}</Typography>
                          <div className="flex gap-1 justify-center">
                            {p.types?.map((t: string) => {
                              const normalizedType = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
                              const colorClass = TYPE_COLORS[normalizedType] || TYPE_COLORS.Normal;
                              return (
                                <Badge 
                                  key={t} 
                                  variant="type" 
                                  color={colorClass} 
                                  className="text-[8px] py-0 px-1.5 h-4.5 cursor-pointer"
                                  onClick={() => onSelectType(t)}
                                >
                                  {t}
                                </Badge>
                              );
                            })}
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {/* Biology Details */}
                <tr className="border-b border-[var(--border-subtle)] bg-black/10">
                  <td colSpan={5} className="p-4 font-bold">
                    <Typography variant="body" className="font-extrabold text-xs tracking-wider uppercase">Biology Details</Typography>
                  </td>
                </tr>
                <tr className="border-b border-[var(--border-subtle)] bg-black/5">
                  <td className="p-4 font-bold"><Typography variant="body" color="subtle">Height</Typography></td>
                  {[...Array(4)].map((_, idx) => {
                    const p = loadedPokemon[idx];
                    return (
                      <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)] font-medium">
                        <Typography component="span">{p && !p.error && p.height ? `${p.height / 10} m` : '-'}</Typography>
                      </td>
                    );
                  })}
                </tr>
                <tr className="border-b border-[var(--border-subtle)]">
                  <td className="p-4 font-bold"><Typography variant="body" color="subtle">Weight</Typography></td>
                  {[...Array(4)].map((_, idx) => {
                    const p = loadedPokemon[idx];
                    return (
                      <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)] font-medium">
                        <Typography component="span">{p && !p.error && p.weight ? `${p.weight / 10} kg` : '-'}</Typography>
                      </td>
                    );
                  })}
                </tr>

                {/* Stats Categories */}
                {['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'].map(s => {
                  const label = s === 'special-attack' ? 'Sp. Atk' : s === 'special-defense' ? 'Sp. Def' : s === 'hp' ? 'hp' : s.toUpperCase();
                  return (
                    <tr key={s} className="border-b border-[var(--border-subtle)] hover:bg-black/5 transition-colors">
                      <td className="p-4 font-bold"><Typography variant="body">{label}</Typography></td>
                      {[...Array(4)].map((_, idx) => {
                        const p = loadedPokemon[idx];
                        if (!p || p.error) return <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)]">-</td>;
                        const val = p.base_stats?.[s] || 0;
                        const isMax = loadedPokemon.filter(item => !item.error).length > 1 && val === maxStats[s] && val > 0;
                        return (
                          <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)] font-mono font-bold">
                            <Typography component="span" className={isMax ? 'text-green-500 font-extrabold' : 'opacity-85'}>
                              {val}
                            </Typography>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Base Stat Total (BST) */}
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--color-primary)]/5">
                  <td className="p-4 font-bold"><Typography variant="body" className="font-extrabold text-[var(--color-primary)]">BST</Typography></td>
                  {[...Array(4)].map((_, idx) => {
                    const p = loadedPokemon[idx];
                    if (!p || p.error) return <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)]">-</td>;
                    const val = getBst(p);
                    const isMax = loadedPokemon.filter(item => !item.error).length > 1 && val === maxStats['bst'] && val > 0;
                    return (
                      <td key={idx} className="p-4 text-center border-l border-[var(--border-subtle)] font-mono font-bold">
                        <Typography component="span" className={isMax ? 'text-green-500 font-extrabold' : 'text-[var(--color-primary)]'}>
                          {val}
                        </Typography>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
