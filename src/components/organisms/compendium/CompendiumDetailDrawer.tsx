import React from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { Button } from '../../atoms/Button';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { TYPE_COLORS } from '../../../constants/compendium';

interface CompendiumDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedEntity: any;
  isLoading: boolean;
}

export const CompendiumDetailDrawer: React.FC<CompendiumDetailDrawerProps> = ({
  isOpen,
  onClose,
  selectedEntity,
  isLoading,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Overlay backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={onClose} />
      
      {/* Drawer content */}
      <div className="relative w-full max-w-lg bg-[var(--bg-panel)] h-full shadow-2xl flex flex-col justify-between border-l border-[var(--border-subtle)] animate-in slide-in-from-right duration-300">
        
        {/* Header */}
        <div className="p-6 border-b border-[var(--border-subtle)] flex justify-between items-center">
          <div>
            <Typography variant="h2" className="flex items-center gap-2 capitalize">
              {selectedEntity ? selectedEntity.name : 'Detail Viewer'}
            </Typography>
            {selectedEntity?.isCustom && <Badge variant="secondary" className="mt-1 text-[10px]">HOMEBREW DEFINITION</Badge>}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="w-10 h-10 rounded-full p-0 flex items-center justify-center border border-[var(--border-subtle)]">
            <X size={18} />
          </Button>
        </div>

        {/* Scrollable details */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isLoading ? (
            <div className="h-48 flex items-center justify-center flex-col gap-3">
              <div className="w-8 h-8 rounded-full border-4 border-[var(--color-brand)] border-t-transparent animate-spin" />
              <Typography variant="caption" color="subtle">Hydrating metadata...</Typography>
            </div>
          ) : selectedEntity?.error ? (
            <div className="text-center py-12">
              <AlertTriangle className="mx-auto text-red-400 mb-2" size={48} />
              <Typography variant="h4">Failed to fetch detailed info</Typography>
              <Typography variant="caption" color="subtle" className="mt-1 block">Check your internet connection or verify custom DB integrity.</Typography>
            </div>
          ) : selectedEntity ? (
            <>
              {/* Pokémon specifics */}
              {selectedEntity.typeCategory === 'pokemon' && (
                <div className="space-y-6">
                  <div className="flex justify-center items-center py-6 bg-black/25 rounded-2xl border border-[var(--border-subtle)] shadow-inner">
                    <img 
                      src={selectedEntity.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${selectedEntity.id}.png`}
                      alt={selectedEntity.name}
                      className="w-40 h-40 object-contain scale-110"
                      onError={(e) => {
                        (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/0.png';
                      }}
                    />
                  </div>

                  {/* Type Badges */}
                  <div className="flex gap-2 justify-center">
                    {selectedEntity.types?.map((t: string) => (
                      <span 
                        key={t}
                        style={{ backgroundColor: TYPE_COLORS[t] || '#a8a878' }}
                        className="px-4 py-1.5 rounded-full text-white font-extrabold text-xs uppercase tracking-wider shadow-md"
                      >
                        {t}
                      </span>
                    ))}
                  </div>

                  {/* Base Stats Matrix */}
                  <div>
                    <Typography variant="h3" className="mb-3 border-b border-[var(--border-subtle)] pb-1">Base Stats Matrix</Typography>
                    <div className="space-y-3">
                      {Object.entries(selectedEntity.base_stats || {}).map(([stat, val]: any) => (
                        <div key={stat} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold uppercase">
                            <span className="opacity-70">{stat.replace('-', ' ')}</span>
                            <span className="font-mono text-[var(--color-brand)]">{val}</span>
                          </div>
                          <div className="w-full bg-black/30 h-2.5 rounded-full overflow-hidden border border-white/5">
                            <div 
                              className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full" 
                              style={{ width: `${Math.min(100, (val / 200) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* General Tabletop Mechanics */}
                  <div className="grid grid-cols-2 gap-4 bg-black/15 p-4 rounded-2xl border border-[var(--border-subtle)]">
                    <div>
                      <span className="opacity-50 block uppercase text-[10px] font-bold">Catch Rate DC</span>
                      <span className="font-extrabold text-lg text-yellow-400">
                        DC {Math.max(1, 30 - Math.floor((selectedEntity.catch_rate || 45) / 10))}
                      </span>
                    </div>
                    <div>
                      <span className="opacity-50 block uppercase text-[10px] font-bold">Grid Movement</span>
                      <span className="font-extrabold text-lg text-green-400">
                        {selectedEntity.tabletop_mechanics?.grid_movement || 30} ft
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Items specifics */}
              {selectedEntity.typeCategory === 'item' && (
                <div className="space-y-6">
                  <div className="flex justify-center items-center py-6 bg-black/25 rounded-2xl border border-[var(--border-subtle)] shadow-inner">
                    <img 
                      src={selectedEntity.sprite_url || `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${selectedEntity.id}.png`}
                      alt={selectedEntity.name}
                      className="w-24 h-24 object-contain scale-125"
                      onError={(e) => {
                        (e.target as any).src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png';
                      }}
                    />
                  </div>

                  <div>
                    <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Item Description</Typography>
                    <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                      {selectedEntity.effect_text || 'No description available.'}
                    </Typography>
                  </div>

                  {selectedEntity.modifiers?.stat_target && selectedEntity.modifiers.stat_target !== 'none' && (
                    <div>
                      <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">VTT Math Modifiers</Typography>
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 flex justify-between items-center">
                        <span className="font-bold text-xs uppercase tracking-wider text-emerald-400">Passive {selectedEntity.modifiers.stat_target.replace('-', ' ')}</span>
                        <span className="font-mono font-black text-emerald-400">x{selectedEntity.modifiers.multiplier}</span>
                      </div>
                    </div>
                  )}

                  {/* Visual Triggers */}
                  {selectedEntity.triggers?.length > 0 && (
                    <div>
                      <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Visual Script Triggers</Typography>
                      <div className="space-y-2">
                        {selectedEntity.triggers.map((t: any, idx: number) => (
                          <div key={idx} className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl font-mono text-[11px] opacity-80 leading-relaxed">
                            <span className="text-yellow-400 uppercase font-black">WHEN {t.trigger_event}</span>
                            <div className="mt-1 pl-4 border-l-2 border-slate-700">
                              <span className="text-indigo-400">Target:</span> {t.target}<br/>
                              <span className="text-green-400">Action:</span> {t.action_type}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Moves specifics */}
              {selectedEntity.typeCategory === 'move' && (
                <div className="space-y-6">
                  <div className="flex gap-4 items-center bg-black/15 p-4 rounded-xl border border-[var(--border-subtle)]">
                    <span 
                      style={{ backgroundColor: TYPE_COLORS[selectedEntity.type] }}
                      className="w-6 h-12 rounded-full shadow shrink-0 block animate-pulse"
                    />
                    <div>
                      <Typography variant="h3" className="font-black capitalize">{selectedEntity.name}</Typography>
                      <Badge variant="default" className="text-[10px] py-0 tracking-wider uppercase opacity-75">{selectedEntity.type}</Badge>
                    </div>
                  </div>

                  <div>
                    <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Move Effect</Typography>
                    <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                      {selectedEntity.effect_text || selectedEntity.description || 'No custom description provided.'}
                    </Typography>
                  </div>

                  {/* Stats Grid */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                      <span className="opacity-50 block uppercase text-[9px] font-bold">Power</span>
                      <span className="font-mono text-lg font-black text-red-400">
                        {selectedEntity.power || selectedEntity.base_power || '--'}
                      </span>
                    </div>
                    <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                      <span className="opacity-50 block uppercase text-[9px] font-bold">Accuracy</span>
                      <span className="font-mono text-lg font-black text-green-400">
                        {selectedEntity.accuracy ? `${selectedEntity.accuracy}%` : '--'}
                      </span>
                    </div>
                    <div className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl text-center">
                      <span className="opacity-50 block uppercase text-[9px] font-bold">PP</span>
                      <span className="font-mono text-lg font-black text-blue-400">
                        {selectedEntity.pp || '--'}
                      </span>
                    </div>
                  </div>

                  {/* Grid Range Tabletop rules */}
                  {selectedEntity.tabletop_mechanics && (
                    <div>
                      <Typography variant="h3" className="mb-3 border-b border-[var(--border-subtle)] pb-1">Tabletop Grid Mechanics</Typography>
                      <div className="space-y-3 bg-black/15 p-4 rounded-xl border border-[var(--border-subtle)] text-xs">
                        <div className="flex justify-between">
                          <span className="opacity-60">Range Type:</span>
                          <span className="font-bold uppercase tracking-wider">{selectedEntity.tabletop_mechanics.range_type}</span>
                        </div>
                        {selectedEntity.tabletop_mechanics.range_type === 'ranged' && (
                          <div className="flex justify-between">
                            <span className="opacity-60">Distance:</span>
                            <span className="font-bold">{selectedEntity.tabletop_mechanics.range_distance} ft ({Math.floor(selectedEntity.tabletop_mechanics.range_distance / 5)} squares)</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="opacity-60">Area of Effect (AoE):</span>
                          <span className="font-bold uppercase tracking-wider">{selectedEntity.tabletop_mechanics.is_aoe ? 'Yes' : 'No'}</span>
                        </div>
                        {selectedEntity.tabletop_mechanics.is_aoe && (
                          <>
                            <div className="flex justify-between">
                              <span className="opacity-60">AoE Shape:</span>
                              <span className="font-bold uppercase tracking-wider text-purple-400">{selectedEntity.tabletop_mechanics.aoe_shape}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="opacity-60">AoE Size:</span>
                              <span className="font-bold">{selectedEntity.tabletop_mechanics.aoe_size} ft</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Abilities specifics */}
              {selectedEntity.typeCategory === 'ability' && (
                <div className="space-y-6">
                  <div>
                    <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Ability Effect</Typography>
                    <Typography variant="body" color="subtle" className="leading-relaxed text-sm">
                      {selectedEntity.effect_text || selectedEntity.description || 'No description available.'}
                    </Typography>
                  </div>

                  {/* Visual Script Triggers (Replaces legacy modifiers) */}
                  {selectedEntity.triggers?.length > 0 && (
                    <div>
                      <Typography variant="h3" className="mb-2 border-b border-[var(--border-subtle)] pb-1">Dynamic Engine Rules</Typography>
                      <div className="space-y-2">
                        {selectedEntity.triggers.map((t: any, idx: number) => (
                          <div key={idx} className="bg-black/20 border border-[var(--border-subtle)] p-3 rounded-xl font-mono text-[11px] opacity-80 leading-relaxed">
                            <span className="text-yellow-400 uppercase font-black">WHEN {t.event?.id || 'event'}</span>
                            <div className="mt-1 pl-4 border-l-2 border-slate-700">
                              <span className="text-indigo-400">Conditions:</span> {t.conditions?.length || 0}<br/>
                              <span className="text-green-400">Actions:</span> {t.actions?.length || 0} ({t.actions?.map((a:any) => a.id).join(', ')})
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Bottom Actions */}
        <div className="p-6 border-t border-[var(--border-subtle)] flex gap-4">
          <Button variant="ghost" onClick={onClose} className="flex-1 border border-[var(--border-subtle)]">
            Close Viewer
          </Button>
        </div>

      </div>
    </div>
  );
};
