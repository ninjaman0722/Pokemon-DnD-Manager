import { baseCatchDC } from '../../../utils/catchFormula';
import React, { useState, useEffect } from 'react';
import { ArrowLeft, ArrowLeftRight, Volume2, Heart, Sparkles } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { Select } from '../../atoms/Select';
import { Input } from '../../atoms/Input';
import { TypeBadge } from '../../atoms/TypeBadge';
import { Tag } from '../../atoms/Tag';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { ItemSprite } from '../../atoms/ItemSprite';
import { Tabs } from '../../molecules/Tabs';
import { fetchEvolutionTree } from '../../../utils/pokeApi/evolution';
import { displayName } from '../../../utils/slug';
import { Checkbox } from '../../atoms/Checkbox';
import { Sprite } from '../../atoms/PokemonSprite';
import { dexNumberOf } from '../../../engine/officialSpecies';

const playAudioCry = (e: React.MouseEvent, id: string | number) => {
  e.stopPropagation();
  const audio = new Audio(`https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`);
  audio.volume = 0.3;
  audio.play().catch(err => console.log('Audio playback failed', err));
};

const Label: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`text-label uppercase text-[var(--text-subtle)] ${className}`}>{children}</div>
);

/** A titled block inside the drawer (SYSTEM.md §8 SectionHeader, as a well). */
const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="flex flex-col gap-3">
    <Typography component="h3" className="text-card text-[var(--text-core)]">{title}</Typography>
    {children}
  </section>
);

const STAT_COLOURS: Record<string, string> = {
  hp: 'bg-[var(--color-hp)]',
  attack: 'bg-[var(--color-attack)]',
  defense: 'bg-[var(--color-defense)]',
  'special-attack': 'bg-[var(--color-special-attack)]',
  'special-defense': 'bg-[var(--color-special-defense)]',
  speed: 'bg-[var(--color-speed)]',
};
const STAT_LABELS: Record<string, string> = { hp: 'HP', attack: 'Atk', defense: 'Def', 'special-attack': 'SpA', 'special-defense': 'SpD', speed: 'Spe' };

const levelLabel = (level: any) => (level === -1 || level === 'evolution' ? 'Evolution' : `Lv ${level}`);

/** A learnset row: move name, DM restraint tags, the level it is learned at. */
const LearnRow: React.FC<{ move: any; restraint?: { restricted?: boolean; specialTraining?: boolean } }> = ({ move, restraint }) => (
  <div className="flex items-center justify-between gap-2 min-h-11 px-3 py-2 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <Typography component="span" className="text-body font-semibold text-[var(--text-core)] truncate">{displayName(move.name)}</Typography>
      {restraint?.restricted && <Tag className="text-[var(--color-danger)]">Restricted</Tag>}
      {restraint?.specialTraining && <Tag className="text-[var(--color-warning)]">Special training</Tag>}
    </div>
    {move.level !== undefined && <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">{levelLabel(move.level)}</Typography>}
  </div>
);

const EvolutionTreeDisplay = ({ trees, handleSelect }: { trees: any[], handleSelect: (name: string) => void }) => {
  if (!trees || trees.length === 0) return null;

  const renderVerticalNode = (node: any, depth = 0, isLast = false) => {
    const nodeDisplayName = displayName(node.rawName || node.name || '');

    return (
      <div key={node.rawName || node.name} className={`flex flex-row relative w-full ${isLast ? '' : 'pb-3'}`}>

        {/* Left gutter: the tree lines and the evolution method */}
        {depth > 0 && (
          <div className="relative shrink-0" style={{ width: '64px' }}>
            <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: 0, width: '1px', height: '28px' }}></div>
            {!isLast && (
              <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: '28px', bottom: 0, width: '1px' }}></div>
            )}
            <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', right: 0, top: '28px', height: '1px' }}></div>

            {node.method && node.methodType !== 'form' && (
              <div
                className="absolute z-20 flex items-center justify-center min-w-7 h-7 px-1 bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-chip cursor-help"
                style={{ left: '30px', top: '28px', transform: 'translate(-50%, -50%)' }}
                title={node.method}
              >
                {node.methodType === 'happiness' && <Heart className="text-[var(--color-danger)]" size={14} fill="currentColor" />}
                {node.methodType === 'item' && <ItemSprite id={node.method.replace(/ /g, '-')} name={node.method} size="sm" />}
                {node.methodType === 'level' && <Typography component="span" className="text-meta tabular-nums text-[var(--text-core)] whitespace-nowrap">{node.method.replace(/^Lv\.?\s*/i, 'Lv ')}</Typography>}
                {node.methodType === 'trade' && <ArrowLeftRight className="text-[var(--color-warning)]" size={14} />}
                {node.methodType === 'other' && <Sparkles className="text-[var(--color-success)]" size={14} />}
              </div>
            )}
          </div>
        )}

        {/* Right column: the node and its children */}
        <div className="flex flex-col flex-1 min-w-0 relative">
          <button
            type="button"
            onClick={() => handleSelect(node.rawName || node.name)}
            className={`flex items-center gap-2 min-h-14 pl-1.5 pr-3 rounded-control border transition-colors cursor-pointer w-48 shrink-0 z-10 relative text-left bg-[var(--bg-surface)] hover:bg-[var(--bg-raised)] ${node.methodType === 'form' ? 'border-dashed border-[var(--border-subtle)]' : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)]'}`}
          >
            <Sprite
              slot="icon"
              url={node.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${node.id}.png`}
              name={node.name}
            />
            <div className="flex flex-col flex-1 min-w-0 justify-center">
              <Typography component="span" className="text-body font-semibold text-[var(--text-core)] truncate">{nodeDisplayName}</Typography>
              {node.methodType === 'form' && <Typography component="span" className="text-meta text-[var(--text-subtle)]">Variant form</Typography>}
            </div>
          </button>

          {node.evolves_to?.length > 0 && (
            <div className="flex flex-col relative mt-3">
              <div className="absolute bg-[var(--border-subtle)]" style={{ left: '29px', top: '-12px', width: '1px', height: '12px' }}></div>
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
    <Section title="Evolution line">
      {trees.map((tree, idx) => (
        <div key={idx} className="overflow-x-auto">
          <div className="w-max min-w-full">{renderVerticalNode(tree)}</div>
        </div>
      ))}
    </Section>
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
  campaignId?: string;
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
  moveRestraints = {},
  campaignId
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
      fetchEvolutionTree(targetId, campaignId)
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
  }, [selectedEntity, campaignId]);

  if (!isOpen || !selectedEntity) return null;

  // the Pokédex number is a label (dex_number); species_id is the species' slug id
  const dexNo = selectedEntity.dex_number ?? dexNumberOf(selectedEntity.species_id) ?? selectedEntity.id ?? 1;
  const idStr = selectedEntity.isCustom ? 'Custom' : `#${String(dexNo).padStart(3, '0')}`;
  const spriteUrl = selectedEntity.sprite_url || selectedEntity.sprites?.front_default || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dexNo}.png`;
  const entitySlug = selectedEntity.slug || selectedEntity.name?.toLowerCase().trim().replace(/\s+/g, '-');
  const learnset: any[] = selectedEntity.learnset
    ? [...(selectedEntity.learnset.level || []), ...(selectedEntity.learnset.tm || []), ...(selectedEntity.learnset.tutor || [])]
    : (selectedEntity._meta?.level_up_moves || selectedEntity.moves || []);
  const habitat = Array.isArray(selectedEntity.habitat)
    ? selectedEntity.habitat.map((h: string) => displayName(h)).join(', ')
    : selectedEntity.habitat ? displayName(String(selectedEntity.habitat)) : '—';
  const rarity = selectedEntity.rarity ? displayName(String(selectedEntity.rarity)) : 'Common';

  const field = (label: string, value: React.ReactNode) => (
    <div className="p-card-sm min-w-0 bg-[var(--bg-panel)]">
      <Label>{label}</Label>
      <div className="text-body tabular-nums text-[var(--text-core)]">{value}</div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end" role="dialog" aria-modal="true" aria-label={selectedEntity.name || 'Details'}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="flex flex-col h-full relative w-full max-w-lg overflow-hidden bg-[var(--bg-panel)] shadow-overlay border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">

        {/* Header: back, name, meta; the same on every entity kind */}
        <header className="flex items-start gap-3 px-4 sm:px-5 pt-4 pb-3 shrink-0">
          <Button variant="ghost" size="sm" aria-label="Close Viewer" className="w-11 min-w-11 h-11 p-0 shrink-0" onClick={onClose}>
            <ArrowLeft size={20} />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <Typography component="h2" className="text-title max-sm:text-2xl text-[var(--text-core)] truncate">{displayName(selectedEntity.name)}</Typography>
              {selectedEntity.typeCategory === 'pokemon' && (
                <Button variant="ghost" size="sm" aria-label="Play Cry" title="Play cry" className="w-11 min-w-11 h-11 p-0 shrink-0" onClick={(e) => playAudioCry(e, dexNo)}>
                  <Volume2 size={18} />
                </Button>
              )}
            </div>
            {selectedEntity.typeCategory === 'pokemon' ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{idStr}</Typography>
                <Typography component="span" className="text-meta text-[var(--text-subtle)]">· {selectedEntity.genus || 'Pokémon'}</Typography>
                {selectedEntity.types?.map((t: string) => <TypeBadge key={t} type={t} size="sm" />)}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {selectedEntity.cost !== undefined && selectedEntity.cost > 0 && <Tag className="tabular-nums">{`₽ ${selectedEntity.cost}`}</Tag>}
                {selectedEntity.availability && <Tag>{displayName(selectedEntity.availability)}</Tag>}
              </div>
            )}
          </div>
        </header>

        {selectedEntity.typeCategory === 'pokemon' && (
          <>
            {/* Hero sprite well (SYSTEM.md §7: hero slot, fills its well) */}
            <div className="px-4 sm:px-5 shrink-0">
              <div className="h-48 sm:h-56 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center p-6">
                <Sprite slot="hero" className="size-full" url={spriteUrl} name={selectedEntity.name} sprites={selectedEntity.sprites} />
              </div>
            </div>

            <Tabs
              aria-label="Pokémon details"
              className="px-4 sm:px-5 mt-3 shrink-0"
              value={activeTab}
              onChange={setActiveTab}
              items={[
                { value: 'bio', label: 'Bio' },
                { value: 'stats', label: 'Stats' },
                { value: 'abilities', label: 'Abilities' },
                { value: 'moves', label: 'Moves' },
              ]}
            />

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-6 [&>*]:shrink-0">
              {isLoading ? (
                <div className="h-48 flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin" />
                </div>
              ) : (
                <>
                  {activeTab === 'bio' && (
                    <>
                      <div className="grid grid-cols-2 gap-px rounded-control overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
                        {field('Height / weight', `${selectedEntity.height ? `${selectedEntity.height} m` : '—'} / ${selectedEntity.weight ? `${selectedEntity.weight} kg` : '—'}`)}
                        {field('Rarity', rarity)}
                        {field('Catch DC', `DC ${baseCatchDC(selectedEntity.catchRate || selectedEntity.catch_rate || 45)}`)}
                        {field('Habitat', habitat)}
                      </div>

                      {(selectedEntity.base_species_id || selectedEntity.forms?.length > 0) && (
                        <Section title="Forms">
                          <div className="flex flex-wrap gap-2">
                            {selectedEntity.base_species_id && (
                              <Button variant="action" size="sm" onClick={() => handlePokemonSelect?.(selectedEntity.base_species_id)}>Form of {displayName(selectedEntity.base_species_id)}</Button>
                            )}
                            {(selectedEntity.forms || []).map((f: string) => (
                              <Button key={f} variant="ghost" size="sm" onClick={() => handlePokemonSelect?.(f)}>{displayName(f)}</Button>
                            ))}
                          </div>
                        </Section>
                      )}

                      {isTreeLoading ? (
                        <Typography component="p" className="text-meta text-[var(--text-subtle)]">Loading evolution tree...</Typography>
                      ) : treeList && treeList.length > 0 ? (
                        <EvolutionTreeDisplay trees={treeList} handleSelect={(name) => { if (handlePokemonSelect) handlePokemonSelect(name); }} />
                      ) : (
                        <Typography component="p" className="text-body text-[var(--text-subtle)]">No evolutions</Typography>
                      )}

                      {learnset.length > 0 && (
                        <Section title="Learnset">
                          <div className="flex flex-col gap-2">
                            {learnset.slice(0, 15).map((m: any, idx: number) => (
                              <LearnRow key={idx} move={m} restraint={moveRestraints[(m.name || '').toLowerCase().trim().replace(/\s+/g, '-')]} />
                            ))}
                          </div>
                        </Section>
                      )}

                      {isDM && (
                        <Card variant="well" padding="md" className="flex flex-col gap-3">
                          <Typography component="h3" className="text-card text-[var(--text-core)]">DM overrides</Typography>
                          <div>
                            <Label className="mb-1">Spawn rarity</Label>
                            <Select
                              native
                              aria-label="Spawn rarity"
                              value={selectedEntity.rarity || selectedEntity.spawn_rarity || ''}
                              onChange={(e) => { if (onUpdateRarity) onUpdateRarity(entitySlug, e.target.value); }}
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
                            <Label className="mb-1">Biomes / habitats</Label>
                            <div className="grid grid-cols-2 gap-x-2">
                              {['Grassland', 'Forest', 'Water', 'Mountain', 'Cave', 'Desert', 'Urban', 'Snow', 'Swamp'].map(biome => {
                                const activeBiomes: string[] = selectedEntity.habitat || [];
                                const isChecked = activeBiomes.includes(biome);
                                return (
                                  <label key={biome} className="flex items-center gap-2 text-body text-[var(--text-core)] cursor-pointer select-none">
                                    <Checkbox
                                      checked={isChecked}
                                      onChange={() => {
                                        const nextBiomes = isChecked ? activeBiomes.filter(b => b !== biome) : [...activeBiomes, biome];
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
                            <div className="grid grid-cols-2 gap-x-2">
                              <label className="flex items-center gap-2 text-body text-[var(--text-core)] cursor-pointer select-none">
                                <Checkbox checked={!!selectedEntity.teamBlocked} onChange={() => onToggleBlacklist(entitySlug, 'team')} color="danger" />
                                Ban from teams
                              </label>
                              <label className="flex items-center gap-2 text-body text-[var(--text-core)] cursor-pointer select-none">
                                <Checkbox checked={!!selectedEntity.wildBlocked} onChange={() => onToggleBlacklist(entitySlug, 'wild')} color="warning" />
                                Ban from the wild
                              </label>
                            </div>
                          )}
                        </Card>
                      )}
                    </>
                  )}

                  {activeTab === 'stats' && (
                    <div className="grid grid-cols-[2.5rem_2.5rem_1fr] items-center gap-x-2 gap-y-2" aria-label="Base stats">
                      {Object.entries(selectedEntity.base_stats || {}).map(([stat, val]: any) => (
                        <React.Fragment key={stat}>
                          <Label>{STAT_LABELS[stat] || stat.replace('-', ' ')}</Label>
                          <Typography component="span" className="text-meta tabular-nums text-right text-[var(--text-core)]">{val}</Typography>
                          <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                            <div className={`h-full rounded-full ${STAT_COLOURS[stat] || 'bg-[var(--color-info)]'}`} style={{ width: `${Math.min(100, (val / 200) * 100)}%` }} />
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  )}

                  {activeTab === 'abilities' && (
                    <div className="flex flex-col gap-2">
                      {(selectedEntity.available_abilities || selectedEntity.abilities || []).map((ab: any, idx: number) => (
                        <div key={idx} className="p-card-sm rounded-control border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          <div className="flex items-center gap-2 mb-1">
                            <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">{displayName(ab.name || ab.ability?.name)}</Typography>
                            {(ab.is_hidden || ab.hidden) && <Tag>Hidden</Tag>}
                          </div>
                          <Typography component="p" className="text-meta text-[var(--text-subtle)]">{ab.desc || 'Ability rules loaded.'}</Typography>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === 'moves' && (
                    <div className="flex flex-col gap-2">
                      {learnset.slice(0, 30).map((m: any, idx: number) => (
                        <LearnRow key={idx} move={m} restraint={moveRestraints[(m.name || '').toLowerCase().trim().replace(/\s+/g, '-')]} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {selectedEntity.typeCategory !== 'pokemon' && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 pb-5 flex flex-col gap-6 [&>*]:shrink-0">
            <Typography component="p" className="text-body text-[var(--text-subtle)]">{selectedEntity.effect_text || selectedEntity.desc || 'No description available.'}</Typography>

            {isDM && (selectedEntity.typeCategory === 'item' || selectedEntity.cost !== undefined) && (
              <Card variant="well" padding="md" className="flex flex-col gap-3">
                <Typography component="h3" className="text-card text-[var(--text-core)]">DM item economics</Typography>
                <div>
                  <Label className="mb-1">Cost (₽)</Label>
                  <Input
                    type="number"
                    aria-label="Cost"
                    value={selectedEntity.cost ?? 200}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      if (onUpdateItemEconomics) onUpdateItemEconomics(entitySlug, val, selectedEntity.availability || 'General-Vendor');
                    }}
                  />
                </div>
                <div>
                  <Label className="mb-1">Availability</Label>
                  <Select
                    native
                    aria-label="Availability"
                    value={selectedEntity.availability || 'General-Vendor'}
                    onChange={(e) => { if (onUpdateItemEconomics) onUpdateItemEconomics(entitySlug, selectedEntity.cost ?? 200, e.target.value); }}
                  >
                    <option value="General-Vendor">General vendor</option>
                    <option value="Guild-Only">Guild only</option>
                    <option value="Rare-Merchant">Rare merchant</option>
                    <option value="Loot-Only">Loot only</option>
                  </Select>
                </div>
              </Card>
            )}

            {isDM && (selectedEntity.typeCategory === 'move' || selectedEntity.power !== undefined || selectedEntity.accuracy !== undefined) && (() => {
              const currentRestraint = moveRestraints[entitySlug] || { restricted: false, specialTraining: false };
              return (
                <Card variant="well" padding="md" className="flex flex-col gap-2">
                  <Typography component="h3" className="text-card text-[var(--text-core)]">DM move restraints</Typography>
                  <label className="flex items-center gap-2 text-body text-[var(--text-core)] cursor-pointer select-none">
                    <Checkbox
                      checked={!!currentRestraint.restricted}
                      onChange={(e) => { if (onUpdateMoveRestraint) onUpdateMoveRestraint(entitySlug, e.target.checked, !!currentRestraint.specialTraining); }}
                      color="danger"
                    />
                    Restrict move globally
                  </label>
                  <label className="flex items-center gap-2 text-body text-[var(--text-core)] cursor-pointer select-none">
                    <Checkbox
                      checked={!!currentRestraint.specialTraining}
                      onChange={(e) => { if (onUpdateMoveRestraint) onUpdateMoveRestraint(entitySlug, !!currentRestraint.restricted, e.target.checked); }}
                      color="warning"
                    />
                    Require special training
                  </label>
                </Card>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};
