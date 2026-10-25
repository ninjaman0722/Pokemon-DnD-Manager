import React from 'react';
import { ArrowUp, ArrowDown, X, Loader2 } from 'lucide-react';
import type { InventoryItem } from '../../schema';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Tabs } from '../molecules/Tabs';
import { MoveRow } from '../molecules/MoveRow';
import { displayName } from '../../utils/slug';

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
  /** A campaign team ban on a move: it can't be learned (TARGET.md Decision 4; OUTSIDE.md 3.7). */
  isBanned?: (moveId: string) => boolean;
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
  learnedMoves,
  isBanned = () => false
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

  // One learnable move (44px row): name left, where it comes from right
  // A banned move can't be picked by anyone; the row says why
  const learnRow = (key: string, move: string, meta: string, onPick: () => void, opts: { muted?: boolean; disabled?: boolean } = {}) => (
    <button
      key={key}
      type="button"
      onClick={isBanned(move) ? undefined : onPick}
      disabled={opts.disabled || isBanned(move)}
      className="w-full min-h-11 flex items-center justify-between gap-3 px-3 rounded-control text-left cursor-pointer hover:bg-[var(--bg-raised)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Typography component="span" className={`text-body font-semibold truncate ${opts.muted ? 'text-[var(--text-subtle)]' : 'text-[var(--text-core)]'}`}>{displayName(move)}</Typography>
      <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">{isBanned(move) ? 'Banned' : meta}</Typography>
    </button>
  );
  const empty = (text: string) => <Typography component="p" className="text-body text-[var(--text-subtle)] px-3 py-2">{text}</Typography>;
  const bagTms = availableMovesFromTMs.filter(m => learnset.machine.includes(m));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2" aria-label="Moves">
        {[0, 1, 2, 3].map((index) => {
          const mName = moveset[index];
          const isSelecting = selectingMoveSlot === index;
          const iconBtn = 'w-11 min-w-11 h-11 p-0 shrink-0';
          return (
            <div key={index} className="flex flex-wrap sm:flex-nowrap items-center gap-1">
              <MoveRow
                moveId={mName || null}
                moveData={mName ? moveDetails[index] || undefined : undefined}
                note={mName ? undefined : 'Empty slot · choose a move'}
                onClick={() => setSelectingMoveSlot(isSelecting ? null : index)}
                title={`Slot ${index + 1}: ${mName ? 'change move' : 'choose a move'}`}
                className={`basis-full sm:basis-0 sm:flex-1 min-w-0 ${isSelecting ? '!border-[var(--color-primary)] !bg-[var(--bg-raised)]' : ''}`}
              />
              <div className="flex ml-auto shrink-0">
              <Button variant="ghost" onClick={() => moveMove(index, 'up')} aria-label={`Move slot ${index + 1} up`} disabled={index === 0} className={iconBtn}>
                <ArrowUp size={18} />
              </Button>
              <Button variant="ghost" onClick={() => moveMove(index, 'down')} aria-label={`Move slot ${index + 1} down`} disabled={index === 3} className={iconBtn}>
                <ArrowDown size={18} />
              </Button>
              <Button variant="ghost" onClick={() => { const nm = [...moveset]; nm[index] = ''; setMoveset(nm); }} aria-label={`Clear slot ${index + 1}`} disabled={!mName} className={`${iconBtn} hover:!text-[var(--color-danger)]`}>
                <X size={18} />
              </Button>
              </div>
            </div>
          );
        })}
      </div>

      {selectingMoveSlot !== null && (
        <Card variant="panel" padding="none" className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 pt-2">
            <Typography component="h3" className="text-card text-[var(--text-core)]">Learn a move · slot {selectingMoveSlot + 1}</Typography>
            <Button variant="ghost" onClick={() => setSelectingMoveSlot(null)} aria-label="Close move picker" className="w-11 min-w-11 h-11 p-0 shrink-0">
              <X size={18} />
            </Button>
          </div>

          <Tabs
            aria-label="Move source"
            className="px-2"
            value={learnerTab}
            onChange={(t) => setLearnerTab(t)}
            items={[
              { value: 'LEVEL', label: 'Level up' },
              { value: 'TMS', label: 'TMs' },
              { value: 'EGG', label: 'Egg / tutor' },
              { value: 'REMEMBER', label: 'Remember' },
            ]}
          />

          <div className="p-2 max-h-64 overflow-y-auto custom-scrollbar">
            {isFetchingLearnset ? (
              <div className="flex items-center gap-2 px-3 min-h-11 text-[var(--text-subtle)]" role="status">
                <Loader2 size={18} className="animate-spin" />
                <Typography component="span" className="text-body">Loading learnset…</Typography>
              </div>
            ) : (
              <div className="flex flex-col">
                {learnerTab === 'LEVEL' && (
                  <>
                    {learnset.levelUp.map((m, i) => learnRow(`lv-${i}`, m.name, `Lv ${m.level}`, () => handleLearnMove(m.name), { muted: m.level > level, disabled: isPlayerView && m.level > level }))}
                    {learnset.levelUp.length === 0 && empty('No level-up moves found.')}
                  </>
                )}

                {learnerTab === 'TMS' && (
                  <>
                    <Typography component="p" className="text-label uppercase text-[var(--text-subtle)] px-3 pt-2 pb-1">From the bag</Typography>
                    {bagTms.length === 0
                      ? empty('No compatible TMs in the bag.')
                      : bagTms.map(m => {
                          const itemEntry = tmMoves.find(i => i.id.endsWith(m));
                          return learnRow(`bag-${m}`, m, `In bag · x${itemEntry?.quantity}`, () => handleLearnMove(m, itemEntry?.id));
                        })}
                    {!isPlayerView && (
                      <>
                        <Typography component="p" className="text-label uppercase text-[var(--text-subtle)] px-3 pt-3 pb-1 mt-2 border-t border-[var(--border-subtle)]">Manual override (all compatible)</Typography>
                        {learnset.machine.map(m => learnRow(`all-${m}`, m, 'TM / HM', () => handleLearnMove(m)))}
                        {learnset.machine.length === 0 && empty('No machine moves found.')}
                      </>
                    )}
                  </>
                )}

                {learnerTab === 'EGG' && (
                  <>
                    {[...learnset.egg, ...learnset.tutor].map(m => learnRow(m, m, 'Egg / tutor', () => !isPlayerView && handleLearnMove(m), { disabled: isPlayerView }))}
                    {learnset.egg.length === 0 && learnset.tutor.length === 0 && empty('No egg or tutor moves found.')}
                  </>
                )}

                {learnerTab === 'REMEMBER' && (
                  <>
                    {learnedMoves.map(m => learnRow(m, m, 'Remember', () => handleLearnMove(m)))}
                    {learnedMoves.length === 0 && empty('No previously learned moves.')}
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
