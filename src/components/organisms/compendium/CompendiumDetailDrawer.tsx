import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, ArrowLeftRight, Volume2, Heart, Sparkles, 
  Swords
} from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { Select } from '../../atoms/Select';
import { Input } from '../../atoms/Input';
import { TYPE_COLORS } from '../../../constants/compendium';
import { fetchEvolutionTree } from '../../../utils/pokeApi';

const TYPE_BG_GRADIENTS: Record<string, string> = {
  normal: 'bg-gradient-to-br from-[var(--color-nord3)] to-[var(--color-nord1)]',
  fire: 'bg-gradient-to-br from-[var(--color-nord11)]/80 to-[var(--color-nord12)]/60',
  water: 'bg-gradient-to-br from-[var(--color-nord10)]/80 to-[var(--color-nord9)]/60',
  grass: 'bg-gradient-to-br from-[var(--color-nord7)]/80 to-[var(--color-nord14)]/60',
  electric: 'bg-gradient-to-br from-[var(--color-nord13)]/80 to-[var(--color-nord12)]/60',
  ice: 'bg-gradient-to-br from-[var(--color-nord8)]/80 to-[var(--color-nord7)]/60',
  fighting: 'bg-gradient-to-br from-[var(--color-nord11)]/90 to-[var(--color-nord3)]/60',
  poison: 'bg-gradient-to-br from-[var(--color-nord15)]/80 to-[var(--color-nord10)]/60',
  ground: 'bg-gradient-to-br from-[var(--color-nord12)]/80 to-[var(--color-nord13)]/60',
  flying: 'bg-gradient-to-br from-[var(--color-nord9)]/80 to-[var(--color-nord4)]/60',
  psychic: 'bg-gradient-to-br from-[var(--color-nord15)]/90 to-[var(--color-nord11)]/60',
  bug: 'bg-gradient-to-br from-[var(--color-nord14)]/90 to-[var(--color-nord7)]/60',
  rock: 'bg-gradient-to-br from-[var(--color-nord2)]/80 to-[var(--color-nord12)]/60',
  ghost: 'bg-gradient-to-br from-[var(--color-nord1)]/90 to-[var(--color-nord15)]/60',
  dragon: 'bg-gradient-to-br from-[var(--color-nord10)]/90 to-[var(--color-nord11)]/60',
  dark: 'bg-gradient-to-br from-[var(--color-nord0)]/90 to-[var(--color-nord2)]/60',
  steel: 'bg-gradient-to-br from-[var(--color-nord3)]/90 to-[var(--color-nord4)]/60',
  fairy: 'bg-gradient-to-br from-[var(--color-nord15)]/80 to-[var(--color-nord4)]/60'
};

const TypeBadge = ({ type }: { type: string }) => (
  <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm ${TYPE_COLORS[type?.toLowerCase()] || TYPE_COLORS.normal}`}>
    {type}
  </span>
);

const playAudioCry = (e: React.MouseEvent, id: string | number) => {
  e.stopPropagation();
  const audio = new Audio(`https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`);
  audio.volume = 0.3;
  audio.play().catch(err => console.log('Audio playback failed', err));
};

const EvolutionTreeDisplay = ({ trees, handleSelect }: { trees: any[], handleSelect: (name: string) => void }) => {
  if (!trees || trees.length === 0) return null;

  const renderVerticalNode = (node: any, depth = 0, isLast = false) => {
    const nodeDisplayName = (node.rawName || node.name || '').replace(/-/g, ' ');

    return (
      <div key={node.rawName || node.name} className={`flex flex-row relative w-full ${isLast ? '' : 'pb-3'}`}>
        
        {/* Left Gutter: Draws the vertical tracking lines and the overlay badge */}
        {depth > 0 && (
          <div className="relative shrink-0" style={{ width: '48px' }}>
            <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: 0, width: '2px', height: '31px' }}></div>
            {!isLast && (
              <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: '31px', bottom: 0, width: '2px' }}></div>
            )}
            <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', right: 0, top: '30px', height: '2px' }}></div>
            
            {node.method && node.methodType !== 'form' && (
              <div 
                className="absolute z-20 flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-full shadow-sm cursor-help hover:bg-[var(--bg-raised)] transition-colors"
                style={{ left: '30px', top: '31px', transform: 'translate(-50%, -50%)', width: '28px', height: '28px' }}
                title={node.method}
              >
                {node.methodType === 'happiness' && <Heart className="text-[var(--color-danger)]" size={14} fill="currentColor" />}
                {node.methodType === 'item' && (
                  <img 
                    src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${node.method.replace(/ /g, '-')}.png`} 
                    alt={node.method} 
                    className="w-5 h-5 object-contain scale-110 drop-shadow-sm rendering-pixelated" 
                    onError={(e) => { (e.target as any).style.display = 'none'; }}
                  />
                )}
                {node.methodType === 'level' && <span className="text-[var(--text-core)] text-[9px] font-black tracking-tighter px-0.5 whitespace-nowrap">{node.method}</span>}
                {node.methodType === 'trade' && <ArrowLeftRight className="text-[var(--color-warning)]" size={14} />}
                {node.methodType === 'other' && <Sparkles className="text-[var(--color-success)]" size={14} />}
              </div>
            )}
          </div>
        )}

        {/* Right Column: Contains the Card and its own Children */}
        <div className="flex flex-col flex-1 min-w-0 relative">
          <div 
            onClick={() => handleSelect(node.rawName || node.name)}
            className={`flex items-center gap-3 bg-[var(--bg-surface)] p-1.5 pr-4 rounded-full border transition-all cursor-pointer shadow-sm hover:shadow-md w-[160px] sm:w-[190px] h-[62px] shrink-0 z-10 relative ${node.methodType === 'form' ? 'border-[var(--color-nord15)]/40 hover:border-[var(--color-nord15)]' : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)] hover:bg-[var(--bg-raised)]'}`}
          >
            <div className="w-12 h-12 rounded-full bg-[var(--bg-panel)] flex items-center justify-center border border-[var(--border-subtle)] overflow-hidden shrink-0 relative">
              <img
                src={node.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${node.id}.png`}
                className="w-10 h-10 object-contain drop-shadow-md relative z-10 rendering-pixelated"
                alt={node.name}
                onError={(e) => { (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
              />
            </div>
            
            <div className="flex flex-col flex-1 min-w-0 justify-center">
               <Typography variant="body" className="text-sm font-bold text-[var(--text-core)] capitalize truncate">{nodeDisplayName}</Typography>
               {node.methodType === 'form' && <Typography variant="caption" className="text-[8px] sm:text-[9px] text-[var(--color-nord15)] uppercase font-bold tracking-wider mt-0.5">Variant Form</Typography>}
            </div>
          </div>

          {node.evolves_to?.length > 0 && (
            <div className="flex flex-col relative mt-3">
               <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: '-12px', width: '2px', height: '12px' }}></div>
               {node.evolves_to.map((child: any, idx: number) => (
                  renderVerticalNode(child, depth + 1, idx === node.evolves_to.length - 1)
               ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mt-6 flex flex-col gap-4 overflow-x-auto scrollbar-hide pb-2">
      <Typography variant="caption" className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-subtle)] mb-1">
        Evolution Line
      </Typography>
      {trees.map((tree, idx) => (
         <div key={idx} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-4 sm:p-5 rounded-3xl shadow-sm w-max min-w-full">
           {renderVerticalNode(tree)}
         </div>
      ))}
    </div>
  );
};

interface CompendiumDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEntity: any;
  isLoading: boolean;
  isDM?: boolean;
  onToggleBlacklist?: (name: string, type: 'team' | 'wild') => void;
  onSelectPokemonByName?: (name: string) => void;
  onSelectPokemon?: (name: string) => void;
  [key: string]: any;
}

export const CompendiumDetailDrawer: React.FC<CompendiumDetailDrawerProps> = ({
  isOpen,
  onClose,
  selectedEntity,
  isLoading,
  isDM,
  onToggleBlacklist,
  onUpdateRarity,
  onUpdateItemEconomics,
  onUpdateBiomeOverride,
  onUpdateMoveRestraint,
  onSelectPokemonByName,
  onSelectPokemon,
  moveRestraints = {}
}) => {
  const handlePokemonSelect = onSelectPokemonByName || onSelectPokemon;
  const [activeTab, setActiveTab] = useState<'bio' | 'stats' | 'abilities' | 'moves'>('bio');
  const [treeList, setTreeList] = useState<any[]>(selectedEntity?.evolutionTrees || []);
  const [isTreeLoading, setIsTreeLoading] = useState(false);

  useEffect(() => {
    if (selectedEntity?.evolutionTrees) {
      setTreeList(selectedEntity.evolutionTrees);
      setIsTreeLoading(false);
      return;
    }

    if (selectedEntity?.typeCategory === 'pokemon' && (selectedEntity?.id || selectedEntity?.species_id || selectedEntity?.name)) {
      let active = true;
      setIsTreeLoading(true);
      const targetId = selectedEntity.species_id || selectedEntity.id || selectedEntity.name;
      fetchEvolutionTree(targetId)
        .then((res: any) => {
          if (active) {
            setTreeList(res || []);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setIsTreeLoading(false);
        });
      return () => { active = false; };
    } else {
      setTreeList([]);
      setIsTreeLoading(false);
    }
  }, [selectedEntity]);

  if (!isOpen || !selectedEntity) return null;

  const type1 = selectedEntity.types?.[0]?.toLowerCase() || 'normal';
  const rawId = selectedEntity.species_id || selectedEntity.id || '1';
  const idStr = selectedEntity.isCustom ? 'CUST' : rawId.toString().padStart(3, '0');
  const gradientClass = TYPE_BG_GRADIENTS[type1] || TYPE_BG_GRADIENTS.normal;
  const spriteUrl = selectedEntity.sprite_url || selectedEntity.sprites?.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${rawId}.png`;

  return (
    <div className="flex flex-col h-full relative w-full overflow-hidden bg-[var(--bg-panel)]">
      
      {/* Mobile Back Button */}
      <button onClick={onClose} aria-label="Close Viewer" className="absolute top-4 left-4 z-50 p-2 bg-black/20 hover:bg-black/40 rounded-full text-white backdrop-blur-sm transition-colors border border-white/10">
        <ArrowLeft size={20} />
      </button>

      {/* Compare Button */}
      <button onClick={() => {}} className="absolute top-4 right-4 z-50 p-2 rounded-full border backdrop-blur-sm transition-colors bg-black/20 text-white border-white/10 hover:bg-black/40">
        <ArrowLeftRight size={20} />
      </button>
      
      {selectedEntity.typeCategory === 'pokemon' && (
        <>
          {/* Header Graphic */}
          <div className={`relative pt-16 sm:pt-20 pb-20 px-6 shrink-0 ${gradientClass} border-b border-[var(--border-subtle)]`}>
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#eceff4 1.5px, transparent 1.5px)', backgroundSize: '16px 16px' }}></div>
            
            <div className="flex justify-between items-start text-white relative z-20">
              <div className="max-w-[70%]">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <Typography variant="h2" className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-md">
                    {selectedEntity.name}
                  </Typography>
                  <button 
                    onClick={(e) => playAudioCry(e, rawId)} 
                    className="p-1.5 bg-black/30 hover:bg-black/50 rounded-full backdrop-blur-md transition-colors border border-white/20 shadow-md"
                    title="Play Cry"
                  >
                    <Volume2 size={16} className="text-white" />
                  </button>
                </div>
                
                <Typography variant="caption" className="text-xs font-bold text-white/80 mb-3 block capitalize">
                  {selectedEntity.genus || 'Pokémon'}
                </Typography>
                
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex gap-1.5">
                    {selectedEntity.types?.map((t: string) => (
                      <TypeBadge key={t} type={t} />
                    ))}
                  </div>
                </div>
              </div>

              <Typography variant="h1" className="text-2xl sm:text-3xl font-black text-white/90 text-right drop-shadow-md">
                #{idStr}
              </Typography>
            </div>
            
            {/* Big Overlapping Sprite */}
            <div className="absolute right-4 bottom-0 z-10 drop-shadow-2xl pointer-events-none">
              <img 
                src={spriteUrl} 
                alt={selectedEntity.name} 
                className="w-36 h-36 sm:w-48 sm:h-48 object-contain scale-110 rendering-pixelated"
                onError={(e) => { (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }}
              />
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex px-4 pt-6 bg-[var(--bg-surface)] rounded-t-3xl -mt-6 border-b border-[var(--border-subtle)] shrink-0 gap-6 overflow-x-auto scrollbar-hide z-20 relative">
            {(['bio', 'stats', 'abilities', 'moves'] as const).map(tab => (
              <button 
                key={tab} 
                onClick={() => setActiveTab(tab)} 
                className={`pb-3 text-xs font-bold uppercase tracking-wider transition-colors relative ${activeTab === tab ? 'text-[var(--color-primary)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
              >
                {tab}
                {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)] rounded-t-full shadow-[0_0_8px_var(--color-primary)]"></div>}
              </button>
            ))}
          </div>

          {/* Scrollable Content Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 relative z-10">
            {isLoading ? (
              <div className="h-48 flex items-center justify-center">
                 <div className="w-8 h-8 rounded-full border-4 border-[var(--color-primary)] border-t-transparent animate-spin" />
              </div>
            ) : (
              <>
                {activeTab === 'bio' && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[var(--bg-surface)] p-4 rounded-3xl border border-[var(--border-subtle)] shadow-sm">
                      <div className="flex flex-col items-center text-center">
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1">Height / Weight</Typography>
                        <Typography variant="body" className="font-extrabold text-sm text-[var(--text-core)]">
                          {selectedEntity.height ? `${selectedEntity.height} m` : '—'} / {selectedEntity.weight ? `${selectedEntity.weight} kg` : '—'}
                        </Typography>
                      </div>
                      <div className="flex flex-col items-center text-center border-x border-[var(--border-subtle)] px-2">
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1">Rarity</Typography>
                        <Typography variant="body" className="font-extrabold text-sm text-[var(--color-primary)] capitalize">
                          {selectedEntity.rarity ? (typeof selectedEntity.rarity === 'string' ? selectedEntity.rarity.charAt(0).toUpperCase() + selectedEntity.rarity.slice(1) : selectedEntity.rarity) : 'Common'}
                        </Typography>
                      </div>
                      <div className="flex flex-col items-center text-center border-r border-[var(--border-subtle)] pr-2">
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1">Catch DC</Typography>
                        <Typography variant="body" className="font-extrabold text-sm text-[var(--color-warning)]">DC {Math.max(1, 30 - Math.floor((selectedEntity.catchRate || selectedEntity.catch_rate || 45) / 10))}</Typography>
                      </div>
                      <div className="flex flex-col items-center text-center">
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1">Habitat</Typography>
                        <Typography variant="body" className="font-extrabold text-xs text-[var(--text-core)] capitalize">
                          {Array.isArray(selectedEntity.habitat) 
                            ? selectedEntity.habitat.map((h: string) => h.charAt(0).toUpperCase() + h.slice(1)).join(', ') 
                            : selectedEntity.habitat ? (typeof selectedEntity.habitat === 'string' ? selectedEntity.habitat.charAt(0).toUpperCase() + selectedEntity.habitat.slice(1) : selectedEntity.habitat) : '—'}
                        </Typography>
                      </div>
                    </div>

                    {/* Evolution Line Diagram */}
                    {isTreeLoading ? (
                      <div className="py-4 text-center">
                        <Typography variant="caption" className="text-xs font-bold uppercase tracking-wider text-[var(--text-subtle)]">Loading evolution tree...</Typography>
                      </div>
                    ) : treeList && treeList.length > 0 ? (
                      <EvolutionTreeDisplay 
                        trees={treeList} 
                        handleSelect={(name) => {
                          if (handlePokemonSelect) handlePokemonSelect(name);
                        }} 
                      />
                    ) : (
                      <Typography variant="caption" className="text-xs italic text-[var(--text-subtle)] block text-center py-2">
                        No evolutions
                      </Typography>
                    )}

                    {/* Learnset Moves Preview */}
                    {(selectedEntity.learnset?.level || selectedEntity._meta?.level_up_moves || selectedEntity.moves || []).length > 0 && (
                      <div className="bg-[var(--bg-surface)] p-4 rounded-3xl border border-[var(--border-subtle)] space-y-3">
                        <Typography variant="h4" className="text-[var(--text-core)]">Learnset</Typography>
                        <div className="space-y-2">
                          {(selectedEntity.learnset ? [...(selectedEntity.learnset.level || []), ...(selectedEntity.learnset.tm || []), ...(selectedEntity.learnset.tutor || [])] : (selectedEntity._meta?.level_up_moves || selectedEntity.moves || [])).slice(0, 15).map((m: any, idx: number) => {
                            const moveSlug = (m.name || '').toLowerCase().trim().replace(/\s+/g, '-');
                            const restraint = moveRestraints[moveSlug];

                            return (
                              <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)]">
                                <div className="flex items-center gap-2">
                                  <Swords size={14} className="text-[var(--text-subtle)]" />
                                  <Typography component="span" variant="body" className="font-bold text-xs capitalize text-[var(--text-core)]">{m.name?.replace(/-/g, ' ')}</Typography>
                                  {restraint?.restricted && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--color-danger)] text-white">
                                      RESTRICTED
                                    </span>
                                  )}
                                  {restraint?.specialTraining && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--color-warning)] text-[var(--bg-surface)]">
                                      Special Training
                                    </span>
                                  )}
                                </div>
                                 {m.level !== undefined && (
                                   <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)]">
                                     {m.level === -1 || m.level === 'evolution' ? 'Evolution' : m.level === 0 ? 'Lv. 0' : `Lv. ${m.level}`}
                                   </Typography>
                                 )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {isDM && (
                      <div className="bg-[var(--bg-surface)] p-4 rounded-3xl border border-[var(--border-subtle)] space-y-3">
                         <Typography variant="h4" className="text-[var(--text-core)]">DM Pokémon Config Override</Typography>
                         <div className="space-y-3">
                           <div>
                             <Typography variant="label" className="text-xs mb-1 block">Spawn Rarity Override</Typography>
                             <Select
                               native
                               value={selectedEntity.rarity || selectedEntity.spawn_rarity || ''}
                               onChange={(e) => {
                                 const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                                 if (onUpdateRarity) onUpdateRarity(entitySlug, e.target.value);
                               }}
                               className="w-full"
                             >
                               <option value="">Default Rarity</option>
                               <option value="Common">Common</option>
                               <option value="Uncommon">Uncommon</option>
                               <option value="Rare">Rare</option>
                               <option value="Epic">Epic</option>
                               <option value="Legendary">Legendary</option>
                             </Select>
                           </div>
                            <div>
                              <Typography variant="label" className="text-xs mb-1.5 block">Override Biomes / Habitats</Typography>
                              <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-subtle)]">
                                {['Grassland', 'Forest', 'Water', 'Mountain', 'Cave', 'Desert', 'Urban', 'Snow', 'Swamp'].map(biome => {
                                  const activeBiomes: string[] = selectedEntity.habitat || [];
                                  const isChecked = activeBiomes.includes(biome);
                                  return (
                                    <label key={biome} className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {
                                          const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                                          const nextBiomes = isChecked
                                            ? activeBiomes.filter(b => b !== biome)
                                            : [...activeBiomes, biome];
                                          if (onUpdateBiomeOverride) onUpdateBiomeOverride(entitySlug, nextBiomes);
                                        }}
                                      />
                                      {biome}
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                            {onToggleBlacklist && (
                              <div className="flex gap-4 pt-2">
                                {(() => {
                                  const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                                  return (
                                    <>
                                      <label className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={!!selectedEntity.teamBlocked}
                                          onChange={() => onToggleBlacklist(entitySlug, 'team')}
                                          className="rounded border-[var(--border-subtle)] text-[var(--color-danger)] focus:ring-0"
                                        />
                                        Ban Team Build
                                      </label>
                                      <label className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={!!selectedEntity.wildBlocked}
                                          onChange={() => onToggleBlacklist(entitySlug, 'wild')}
                                          className="rounded border-[var(--border-subtle)] text-[var(--color-warning)] focus:ring-0"
                                        />
                                        Ban Wild Spawn
                                      </label>
                                    </>
                                  );
                                })()}
                              </div>
                            )}
                         </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'stats' && (
                  <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    {Object.entries(selectedEntity.base_stats || {}).map(([stat, val]: any) => (
                      <div key={stat} className="flex items-center gap-4">
                        <Typography variant="caption" className="w-20 text-right text-[10px] font-bold text-[var(--text-subtle)] uppercase">{stat.replace('-', ' ')}</Typography>
                        <Typography variant="body" className="w-8 font-black text-sm text-[var(--text-core)]">{val}</Typography>
                        <div className="flex-1 h-2.5 bg-[var(--bg-surface)] rounded-full overflow-hidden shadow-inner border border-white/5">
                          <div className={`h-full rounded-full ${stat === 'hp' ? 'bg-[var(--color-success)]' : stat === 'attack' || stat === 'special-attack' ? 'bg-[var(--color-danger)]' : stat === 'speed' ? 'bg-[var(--color-warning)]' : 'bg-[var(--color-info)]'}`} style={{ width: `${Math.min(100, (val / 200) * 100)}%` }}></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'abilities' && (
                  <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    {(selectedEntity.available_abilities || selectedEntity.abilities || []).map((ab: any, idx: number) => (
                      <div key={idx} className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-start gap-3">
                        <Sparkles className={`shrink-0 mt-1 ${ab.is_hidden || ab.hidden ? 'text-[var(--color-nord15)]' : 'text-[var(--color-primary)]'}`} size={20} />
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <Typography variant="body" className="font-bold text-[var(--text-core)] text-sm capitalize">{ab.name || ab.ability?.name}</Typography>
                            {(ab.is_hidden || ab.hidden) && <span className="text-[9px] uppercase font-bold border border-[var(--color-nord15)] text-[var(--color-nord15)] bg-[var(--bg-panel)] px-1.5 py-0.5 rounded">Hidden</span>}
                          </div>
                          <Typography variant="caption" className="text-xs text-[var(--text-subtle)] leading-relaxed">{ab.desc || 'Ability rules loaded.'}</Typography>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'moves' && (
                  <div className="space-y-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    {(selectedEntity.learnset ? [...(selectedEntity.learnset.level || []), ...(selectedEntity.learnset.tm || []), ...(selectedEntity.learnset.tutor || [])] : (selectedEntity._meta?.level_up_moves || selectedEntity.moves || [])).slice(0, 30).map((m: any, idx: number) => {
                      const moveSlug = (m.name || '').toLowerCase().trim().replace(/\s+/g, '-');
                      const restraint = moveRestraints[moveSlug];

                      return (
                        <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                          <div className="flex items-center gap-3">
                            <Swords size={16} className="text-[var(--text-subtle)]" />
                            <Typography component="span" variant="body" className="font-bold text-xs capitalize text-[var(--text-core)]">{m.name?.replace(/-/g, ' ')}</Typography>
                            {restraint?.restricted && (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--color-danger)] text-white">
                                RESTRICTED
                              </span>
                            )}
                            {restraint?.specialTraining && (
                              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--color-warning)] text-[var(--bg-surface)]">
                                Special Training
                              </span>
                            )}
                          </div>
                          {m.level !== undefined && (
                            <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 rounded border border-[var(--border-subtle)]">
                              {m.level === -1 || m.level === 'evolution' ? 'Evolution' : m.level === 0 ? 'Lv. 0' : `Lv. ${m.level}`}
                            </Typography>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {selectedEntity.typeCategory !== 'pokemon' && (
        <div className="p-6 h-full flex flex-col space-y-6 overflow-y-auto">
          <div>
            <div className="flex items-center justify-between gap-4 mb-2">
              <Typography variant="h2" className="capitalize text-[var(--text-core)]">{selectedEntity.name}</Typography>
              {selectedEntity.cost !== undefined && selectedEntity.cost > 0 && (
                <Typography variant="h3" className="font-extrabold text-emerald-400">
                  {`₽${selectedEntity.cost}`}
                </Typography>
              )}
            </div>
            {selectedEntity.availability && (
              <span className="inline-block text-[10px] font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40 uppercase">
                {selectedEntity.availability}
              </span>
            )}
          </div>
          <Typography variant="body" className="text-[var(--text-subtle)]">{selectedEntity.effect_text || selectedEntity.desc || 'No description available.'}</Typography>

          {isDM && (selectedEntity.typeCategory === 'item' || selectedEntity.cost !== undefined) && (
            <div className="bg-[var(--bg-surface)] p-4 rounded-3xl border border-[var(--border-subtle)] space-y-4">
              <Typography variant="h4" className="text-[var(--text-core)]">DM Item Economics Override</Typography>
              <div className="space-y-3">
                <div>
                  <Typography variant="label" className="text-xs mb-1 block">Cost (Pokédollars)</Typography>
                  <Input
                    type="number"
                    value={selectedEntity.cost ?? 200}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                      if (onUpdateItemEconomics) onUpdateItemEconomics(entitySlug, val, selectedEntity.availability || 'General-Vendor');
                    }}
                  />
                </div>
                <div>
                  <Typography variant="label" className="text-xs mb-1 block">Availability</Typography>
                  <Select
                    native
                    value={selectedEntity.availability || 'General-Vendor'}
                    onChange={(e) => {
                      const val = e.target.value;
                      const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                      if (onUpdateItemEconomics) onUpdateItemEconomics(entitySlug, selectedEntity.cost ?? 200, val);
                    }}
                  >
                    <option value="General-Vendor">General-Vendor</option>
                    <option value="Guild-Only">Guild-Only</option>
                    <option value="Rare-Merchant">Rare-Merchant</option>
                    <option value="Loot-Only">Loot-Only</option>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {isDM && (selectedEntity.typeCategory === 'move' || selectedEntity.power !== undefined || selectedEntity.accuracy !== undefined) && (
            <div className="bg-[var(--bg-surface)] p-4 rounded-3xl border border-[var(--border-subtle)] space-y-4">
              <Typography variant="h4" className="text-[var(--text-core)]">DM Move Restraint Override</Typography>
              <div className="space-y-3">
                {(() => {
                  const moveSlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
                  const currentRestraint = moveRestraints[moveSlug] || { restricted: false, specialTraining: false };
                  return (
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!currentRestraint.restricted}
                          onChange={(e) => {
                            if (onUpdateMoveRestraint) onUpdateMoveRestraint(moveSlug, e.target.checked, !!currentRestraint.specialTraining);
                          }}
                          className="rounded border-[var(--border-subtle)] text-[var(--color-danger)] focus:ring-0"
                        />
                        Restrict Move Globally
                      </label>
                      <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={!!currentRestraint.specialTraining}
                          onChange={(e) => {
                            if (onUpdateMoveRestraint) onUpdateMoveRestraint(moveSlug, !!currentRestraint.restricted, e.target.checked);
                          }}
                          className="rounded border-[var(--border-subtle)] text-[var(--color-warning)] focus:ring-0"
                        />
                        Require Special Training
                      </label>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
