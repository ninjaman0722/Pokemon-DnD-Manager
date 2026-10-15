import React from 'react';
import { ArrowUp, ArrowDown, X, Loader2, Search, Sparkles, Sword, Zap, Info } from 'lucide-react';
import { TYPE_COLORS, typeColor } from '../../utils/constants';
import type { InventoryItem } from '../../schema';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';

interface PokemonMovesTabProps {
  moveset: string[];
  setMoveset: (moves: string[]) => void;
  moveDetails: any[];
  selectingMoveSlot: number | null;
  setSelectingMoveSlot: (slot: number | null) => void;
  learnerTab: 'LEVEL' | 'TMS' | 'EGG' | 'REMEMBER';
  setLearnerTab: (tab: 'LEVEL' | 'TMS' | 'EGG' | 'REMEMBER') => void;
  isFetchingLearnset: boolean;
  learnset: {
    levelUp: { level: number; name: string }[];
    machine: string[];
    egg: string[];
    tutor: string[];
  };
  level: number;
  handleLearnMove: (moveName: string, consumedItemKey?: string) => void;
  availableMovesFromTMs: string[];
  tmMoves: InventoryItem[];
  isPlayerView: boolean;
  learnedMoves: string[];
}

export const PokemonMovesTab: React.FC<PokemonMovesTabProps> = ({
  moveset,
  setMoveset,
  moveDetails,
  selectingMoveSlot,
  setSelectingMoveSlot,
  learnerTab,
  setLearnerTab,
  isFetchingLearnset,
  learnset,
  level,
  handleLearnMove,
  availableMovesFromTMs,
  tmMoves,
  isPlayerView,
  learnedMoves
}) => {

  const moveMove = (index: number, dir: 'up' | 'down') => {
    if (dir === 'up' && index > 0) {
      const newMoves = [...moveset];
      [newMoves[index - 1], newMoves[index]] = [newMoves[index], newMoves[index - 1]];
      setMoveset(newMoves);
    } else if (dir === 'down' && index < 3) {
      const newMoves = [...moveset];
      [newMoves[index + 1], newMoves[index]] = [newMoves[index], newMoves[index + 1]];
      setMoveset(newMoves);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((index) => {
          const mName = moveset[index];
          const mData = moveDetails[index];
          const isSelecting = selectingMoveSlot === index;

          const typeKey = mData?.type?.toLowerCase();
          const hasTypeColor = !!(typeKey && TYPE_COLORS[typeKey]);

          const cardStyle: React.CSSProperties = hasTypeColor
            ? {
                border: isSelecting ? `2px solid ${typeColor(typeKey)}` : `1px solid ${typeColor(typeKey, 23)}`,
                background: `linear-gradient(135deg, var(--bg-surface) 60%, ${typeColor(typeKey, 9)} 100%)`,
                boxShadow: isSelecting ? `0 0 20px ${typeColor(typeKey, 31)}` : `0 4px 12px ${typeColor(typeKey, 4)}`,
              }
            : {};

          return (
            <Card key={index} 
              variant="surface"
              padding="md"
              style={cardStyle}
              className={`flex flex-col gap-2 relative transition-all duration-300 cursor-pointer hover:-translate-y-0.5 hover:shadow-md ${
                isSelecting && !hasTypeColor 
                  ? 'border-[var(--color-primary)] shadow-[var(--shadow-card)]' 
                  : !hasTypeColor 
                    ? 'hover:border-[var(--border-subtle)]/80' 
                    : ''
              }`}
              onClick={() => setSelectingMoveSlot(isSelecting ? null : index)} elevation={1}>
              <div className="flex justify-between items-center">
                <Typography variant="label" color="subtle">SLOT {index + 1}</Typography>
                <div className="flex gap-1">
                  <Button variant="ghost" onClick={(e) => { e.stopPropagation(); moveMove(index, 'up'); }} aria-label={`Move slot ${index + 1} up`} disabled={index === 0} className="relative text-[var(--text-subtle)] hover:text-[var(--text-core)] disabled:opacity-20 min-w-0 p-0 w-11 h-11 flex items-center justify-center bg-transparent border-none">
                    <ArrowUp size={18}/>
                  </Button>
                  <Button variant="ghost" onClick={(e) => { e.stopPropagation(); moveMove(index, 'down'); }} aria-label={`Move slot ${index + 1} down`} disabled={index === 3} className="relative text-[var(--text-subtle)] hover:text-[var(--text-core)] disabled:opacity-20 min-w-0 p-0 w-11 h-11 flex items-center justify-center bg-transparent border-none">
                    <ArrowDown size={18}/>
                  </Button>
                  <Button variant="ghost" onClick={(e) => { e.stopPropagation(); const nm = [...moveset]; nm[index] = ''; setMoveset(nm); }} aria-label={`Clear slot ${index + 1}`} className="relative text-[var(--text-core)] opacity-50 hover:text-[var(--color-hp-low)] ml-2 min-w-0 p-0 w-11 h-11 flex items-center justify-center bg-transparent border-none">
                    <X size={18}/>
                  </Button>
                </div>
              </div>

              {mData ? (
                <div className="flex flex-col gap-1.5">
                  <Typography variant="h4" className="capitalize leading-tight">{mName.replace(/-/g, ' ')}</Typography>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="type" color={TYPE_COLORS[mData.type.toLowerCase()]}>{mData.type}</Badge>
                    {mData.category === 'physical' && (
                      <Typography component="span" className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black uppercase bg-gradient-to-r from-alert-500 to-ember-600 text-white border border-[var(--color-danger)]/30 shadow-[var(--shadow-card)] tracking-wider">
                        <Sword size={10} className="text-white" /> Physical
                      </Typography>
                    )}
                    {mData.category === 'special' && (
                      <Typography component="span" className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black uppercase bg-gradient-to-r from-ocean-600 to-dusk-600 text-white border border-[var(--color-primary)]/30 shadow-[var(--shadow-card)] tracking-wider">
                        <Zap size={10} className="text-white" /> Special
                      </Typography>
                    )}
                    {mData.category === 'status' && (
                      <Typography component="span" className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-black uppercase bg-gradient-to-r from-steel-500 to-rock-500 text-white border border-[var(--border-subtle)]/30 shadow-[var(--shadow-card)] tracking-wider">
                        <Info size={10} className="text-white" /> Status
                      </Typography>
                    )}
                  </div>
                  <div className="flex justify-between text-xs font-mono mt-2 border-t border-[var(--border-subtle)]/60 pt-2 text-[var(--text-subtle)]">
                    <div className="flex items-center gap-1">
                      <Typography component="span" >Pwr:</Typography>
                      <Typography component="span" className="text-[var(--text-core)] font-black">{mData.power || '—'}</Typography>
                    </div>
                    <div className="flex items-center gap-1">
                      <Typography component="span" >Acc:</Typography>
                      <Typography component="span" className="text-[var(--text-core)] font-black">{mData.accuracy || '—'}</Typography>
                    </div>
                    <div className="flex items-center gap-1">
                      <Typography component="span" >PP:</Typography>
                      <Typography component="span" className="text-[var(--text-core)] font-black">{mData.pp}</Typography>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-grow flex flex-col items-center justify-center opacity-50 py-4">
                  {mName ? <><Loader2 size={16} className="animate-spin mb-1" /> Loading...</> : <><Search size={16} className="mb-1" /> Click to Learn Move</>}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {selectingMoveSlot !== null && (
        <Card padding="none" className="mt-6 border-[var(--color-primary)]/50 shadow-2xl animate-in fade-in slide-in-from-top-4 overflow-hidden" elevation={1}>
          <div className="bg-[var(--color-primary)]/20 border-b border-[var(--color-primary)]/50 p-3 flex justify-between items-center">
            <Typography variant="h3" className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[var(--text-core)]">
              <Sparkles size={16} className="text-star-400" /> Learn Move (Slot {selectingMoveSlot + 1})
            </Typography>
            <Button variant="ghost" onClick={() => setSelectingMoveSlot(null)} aria-label="Close move picker" className="relative text-[var(--text-subtle)] hover:text-[var(--text-core)] min-w-0 p-0 w-11 h-11 flex items-center justify-center bg-transparent border-none">
              <X size={18}/>
            </Button>
          </div>
          
          <div className="flex bg-black/20 border-b border-[var(--border-subtle)] shadow-inner">
            {['LEVEL', 'TMS', 'EGG', 'REMEMBER'].map(t => (
              <Button 
                variant="ghost"
                key={t}
                onClick={() => setLearnerTab(t as any)}
                className={`flex-1 py-2.5 px-2 min-h-[44px] flex items-center justify-center text-xs font-bold tracking-widest transition-colors border-b-2 rounded-none bg-transparent border-none ${learnerTab === t ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--bg-surface)]' : 'border-transparent opacity-50 hover:opacity-100 hover:bg-[var(--bg-panel)]/50'}`}
              >
                {t}
              </Button>
            ))}
          </div>

          <div className="p-4 max-h-64 overflow-y-auto custom-scrollbar bg-black/20 shadow-inner">
            {isFetchingLearnset ? (
              <div className="flex justify-center py-8 opacity-50"><Loader2 className="animate-spin" /></div>
            ) : (
              <div className="space-y-1">
                {learnerTab === 'LEVEL' && (
                  <>
                    {learnset.levelUp.map((m, i) => {
                      const canLearn = m.level <= level;
                      return (
                        <Button 
                          variant="ghost"
                          key={i}
                          onClick={() => handleLearnMove(m.name)}
                          className={`w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors text-left font-normal ${canLearn ? 'hover:bg-[var(--color-primary)]/30 cursor-pointer' : 'opacity-40 hover:bg-[var(--bg-surface)] cursor-pointer'}`}
                        >
                          <Typography variant="body" className="capitalize font-semibold">{m.name.replace(/-/g, ' ')}</Typography>
                          <Typography variant="caption" className="font-mono text-xs opacity-70">Lv {m.level}</Typography>
                        </Button>
                      );
                    })}
                    {learnset.levelUp.length === 0 && <Typography variant="caption" color="subtle" className="text-center py-4 block">No level-up moves found.</Typography>}
                  </>
                )}

                {learnerTab === 'TMS' && (
                  <>
                    <div className="mb-4">
                      <Typography variant="label" className="mb-2 px-2 block">Use Trainer Item</Typography>
                      {availableMovesFromTMs.filter(m => learnset.machine.includes(m)).length === 0 ? (
                        <Typography variant="caption" color="subtle" className="px-2 italic block">No compatible TMs in bag.</Typography>
                      ) : (
                        availableMovesFromTMs.filter(m => learnset.machine.includes(m)).map(m => {
                          const itemEntry = tmMoves.find(i => i.id.endsWith(m));
                          return (
                            <Button variant="ghost"
                              key={`bag-${m}`}
                              onClick={() => handleLearnMove(m, itemEntry?.id)}
                              className="w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors text-left hover:bg-[var(--color-success)]/30 text-[var(--color-success)] cursor-pointer font-normal p-3">
                              <Typography variant="body" className="capitalize font-semibold">{m.replace(/-/g, ' ')}</Typography>
                              <Typography variant="caption" className="font-mono text-xs">In Bag (x{itemEntry?.quantity})</Typography>
                            </Button>
                          );
                        })
                      )}
                    </div>
                    
                    {!isPlayerView && (
                      <div>
                        <Typography variant="label" className="mb-2 px-2 border-t border-[var(--border-subtle)] pt-3 block">Manual Override (All Compatible)</Typography>
                        {learnset.machine.map(m => (
                          <Button 
                            variant="ghost"
                            key={`all-${m}`}
                            onClick={() => handleLearnMove(m)}
                            className={`w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors text-left hover:bg-[var(--color-primary)]/30 cursor-pointer font-normal`}
                          >
                            <Typography variant="body" className="capitalize font-semibold">{m.replace(/-/g, ' ')}</Typography>
                            <Typography variant="caption" className="font-mono text-xs opacity-70">TM/HM</Typography>
                          </Button>
                        ))}
                        {learnset.machine.length === 0 && <Typography variant="caption" color="subtle" className="text-center py-4 block">No machine moves found.</Typography>}
                      </div>
                    )}
                  </>
                )}

                {learnerTab === 'EGG' && (
                  <>
                    {[...learnset.egg, ...learnset.tutor].map(m => (
                      <Button 
                        variant="ghost"
                        key={m}
                        onClick={() => !isPlayerView && handleLearnMove(m)}
                        disabled={isPlayerView}
                        className={`w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors text-left font-normal ${!isPlayerView ? 'hover:bg-[var(--color-primary)]/30 cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
                      >
                        <Typography variant="body" className="capitalize font-semibold">{m.replace(/-/g, ' ')}</Typography>
                        <Typography variant="caption" className="font-mono text-xs opacity-70">Egg/Tutor</Typography>
                      </Button>
                    ))}
                    {learnset.egg.length === 0 && learnset.tutor.length === 0 && <Typography variant="caption" color="subtle" className="text-center py-4 block">No egg/tutor moves found.</Typography>}
                  </>
                )}

                {learnerTab === 'REMEMBER' && (
                  <>
                    {learnedMoves.map(m => (
                      <Button variant="ghost"
                        key={m}
                        onClick={() => handleLearnMove(m)}
                        className="w-full flex justify-between items-center p-2 rounded-lg text-sm transition-colors text-left hover:bg-[var(--color-primary)]/30 text-[var(--color-primary)] cursor-pointer font-normal p-3">
                        <Typography variant="body" className="capitalize font-semibold">{m.replace(/-/g, ' ')}</Typography>
                        <Typography variant="caption" className="font-mono text-xs">Remember</Typography>
                      </Button>
                    ))}
                    {learnedMoves.length === 0 && <Typography variant="caption" color="subtle" className="text-center py-4 block">No previously learned moves.</Typography>}
                  </>
                )}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
};
