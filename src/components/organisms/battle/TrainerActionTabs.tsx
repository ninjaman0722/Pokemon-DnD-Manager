// The tabs of a trainer's command modal (TrainerBattlePanel): Fight (move picker), Party (switch), Bag (items), Run.
import { useState, type ReactNode } from 'react';
import { Button } from '../../atoms/Button';
import { MoveRow } from '../../molecules/MoveRow';
import { Sprite } from '../../atoms/PokemonSprite';
import { ItemSprite } from '../../atoms/ItemSprite';
import { Typography } from '../../atoms/Typography';
import { Tag } from '../../atoms/Tag';
import { StatusTag } from '../../atoms/StatusTag';
import { displayName, pokemonName } from '../../../utils/slug';
import type { PokemonInstance, Trainer } from '../../../schema';
import { transformationOption } from '../../../engine/transformations';
import { bagItemPicksMove, isBagItem, movePPList } from '../../../engine/bagItems';
import { disabledMoveReason, mustStruggle, STRUGGLE_MOVE, usableMoves, type BattleCombatant as Combatant } from '../../../engine/battleSetup';

interface MovePickerProps {
  pkmn: Combatant;
  session: any;
  /** The Pokémon's transformation (Mega Evolution...) is toggled on for this turn */
  transformOn: boolean;
  onToggleTransform: () => void;
  isLoadingMove: boolean;
  onPickMove: (move: string) => void;
}

/** Fight: the transformation toggle and the Pokémon's usable moves (locked ones show why, PS onDisableMove). */
export function MovePicker({ pkmn, session, transformOn, onToggleTransform, isLoadingMove, onPickMove }: MovePickerProps) {
  return (
    <div className="space-y-3">
      {transformationOption(pkmn, session) && (
        <button
          type="button"
          aria-pressed={transformOn}
          onClick={onToggleTransform}
          className={`w-full min-h-11 rounded-control border text-body font-semibold cursor-pointer transition-colors ${transformOn ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)]' : 'border-[var(--color-primary)] text-[var(--text-core)] hover:bg-[var(--bg-raised)]'}`}
        >
          {transformOn ? `${transformationOption(pkmn, session)!.label} this turn` : transformationOption(pkmn, session)!.label}
        </button>
      )}
      <Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">Moves</Typography>
      <div className="grid grid-cols-1 gap-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {usableMoves(pkmn).map((m) => {
          const detail = pkmn.moves_details?.[m];
          // PS onDisableMove: choice lock, Disable, Taunt, Throat Chop, Heal Block, Assault Vest
          const blockedBy = disabledMoveReason(pkmn, m, detail);
          return (
            <MoveRow
              key={m}
              moveId={m}
              moveData={detail}
              currentPp={detail?.pp}
              disabled={isLoadingMove || !!blockedBy}
              note={blockedBy || undefined}
              onClick={() => onPickMove(m)}
            />
          );
        })}
        {usableMoves(pkmn).length === 0 && (
          <Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">
            No moves assigned to this Pokémon.
          </Typography>
        )}
        {/* PS sim/side.ts chooseMove: every move disabled (no PP...) leaves only Struggle */}
        {mustStruggle(pkmn) && (
          <MoveRow moveId="Struggle" moveData={STRUGGLE_MOVE} disabled={isLoadingMove} onClick={() => onPickMove('Struggle')} />
        )}
      </div>
    </div>
  );
}

interface SwitchPanelProps {
  party: PokemonInstance[];
  activePokemonIds: string[];
  onSwitchIn: (pokemonId: string) => void;
  /** Opens a party member's summary (absent: no Summary button) */
  onSummary?: (pokemonId: string) => void;
}

/** Party: switch a benched Pokémon in, or open its summary. */
export function SwitchPanel({ party, activePokemonIds, onSwitchIn, onSummary }: SwitchPanelProps) {
  return (
    <div className="space-y-3">
      <Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">Party Pokémon</Typography>
      <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {party.map((p) => {
          const isActiveOnField = activePokemonIds.includes(p.id);
          const isFaint = p.current_hp === 0;

          return (
            <div
              key={p.id}
              className="flex justify-between items-center px-3 py-2 min-h-14 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control gap-3 flex-wrap"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sprite url={p.sprite_url} name={p.name} sprites={p.sprites} slot="icon" />
                <div className="min-w-0">
                  <Typography component="span" className="font-semibold text-body truncate block text-[var(--text-core)]">
                    {pokemonName(p)}
                  </Typography>
                  <Typography component="span" className="text-meta tabular-nums block text-[var(--text-subtle)]">
                    HP {p.current_hp}/{p.max_hp}
                  </Typography>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                {isActiveOnField ? (
                  <Tag>On field</Tag>
                ) : isFaint ? (
                  <StatusTag status="fainted" />
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onSwitchIn(p.id)}
                    
                  >
                    Switch In
                  </Button>
                )}

                {onSummary && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onSummary(p.id)}
                    
                  >
                    Summary
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface BagPanelProps {
  inventory: Trainer['inventory'];
  /** The trainer's party (benched and fainted too): who an item can be used on */
  party: { id: string; name?: string; species_id?: string; current_hp: number; max_hp: number; moves_details?: Record<string, any>; moveset?: (string | null)[] }[];
  /** itemMove: the move it restores PP to, for an item that asks (Ether: engine/bagItems.ts bagItemPicksMove) */
  onUse: (itemKey: string, targetId: string, itemMove?: string) => void;
  /** Wording for the empty bag ("Your Bag is empty." for a player) */
  emptyText?: string;
}

/**
 * Bag: the trainer's items that do something in battle (an on_bag_use rule: engine/bagItems.ts) with a quantity
 * left; Use, then pick the party member it is used on, then (Ether and items like it) the move it restores. Using an
 * item takes the Pokémon's turn.
 */
export function BagPanel({ inventory, party, onUse, emptyText = 'No items usable in battle.' }: BagPanelProps) {
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const [forMon, setForMon] = useState<BagPanelProps['party'][number] | null>(null);
  const items = Object.entries(inventory || {})
    .filter(([key, item]: [string, any]) => item && item.quantity > 0 && (isBagItem(item.id) || isBagItem(key) || isBagItem(item.name)))
    .map(([key, item]: [string, any]) => ({ ...item, key: isBagItem(item.id) ? item.id : isBagItem(key) ? key : item.name }));

  const header = (text: ReactNode, onBack: () => void) => (
    <div className="flex items-center justify-between gap-2 mb-2">
      <Typography component="span" className="text-body font-semibold text-[var(--text-core)]">{text}</Typography>
      <Button variant="ghost" size="sm" onClick={onBack} >
        Back
      </Button>
    </div>
  );

  if (picked && forMon) {
    return (
      <div className="space-y-3" data-testid="bag-move-picker">
        {header(<>Restore PP to which of <strong className="capitalize">{forMon.name || forMon.species_id}</strong>'s moves?</>, () => setForMon(null))}
        <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
          {movePPList(forMon).map(m => (
            <Button key={m.name} variant="action" size="sm" onClick={() => onUse(picked.id, forMon.id, m.name)}
              className="w-full min-h-11 flex !justify-between items-center gap-3 px-3 text-left">
              <Typography component="span" className="font-semibold text-body truncate">{displayName(m.name)}</Typography>
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">PP {m.pp ?? '—'}/{m.max ?? '—'}</Typography>
            </Button>
          ))}
          {movePPList(forMon).length === 0 && (
            <Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">No moves known.</Typography>
          )}
        </div>
      </div>
    );
  }

  if (picked) {
    return (
      <div className="space-y-3">
        {header(<>Use <strong className="capitalize">{picked.name}</strong> on:</>, () => setPicked(null))}
        <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
          {party.map(p => (
            <Button key={p.id} variant="action" size="sm" onClick={() => (bagItemPicksMove(picked.id) ? setForMon(p) : onUse(picked.id, p.id))}
              className="w-full min-h-11 flex !justify-between items-center gap-3 px-3 text-left">
              <Typography component="span" className="font-semibold text-body truncate">{p.name || p.species_id}</Typography>
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">
                {p.current_hp > 0 ? `HP ${p.current_hp}/${p.max_hp}` : 'Fainted'}
              </Typography>
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">Bag</Typography>
      <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {items.map((item: any) => (
          <div
            key={item.key}
            className="flex justify-between items-center px-3 py-2 min-h-14 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control gap-3"
          >
            <div className="flex items-center gap-2 min-w-0">
              {item.sprite_url ? (
                <img src={item.sprite_url} alt={item.name} className="w-8 h-8 object-contain shrink-0 rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
              ) : (
                <ItemSprite id={item.id} name={item.name} size="sm" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-body truncate text-[var(--text-core)]">
                  {item.name} <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">×{item.quantity}</Typography>
                </div>
                <Typography component="span" className="text-meta text-[var(--text-subtle)] block line-clamp-2">
                  {item.effect_text || 'No effect text.'}
                </Typography>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setPicked({ id: item.key, name: item.name })}
              className="shrink-0"
            >
              Use
            </Button>
          </div>
        ))}
        {items.length === 0 && (
          <Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">
            {emptyText}
          </Typography>
        )}
      </div>
    </div>
  );
}

/** Run: confirm fleeing (the DM decides whether it works). */
export function RunPanel({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="py-2 space-y-3">
      <Typography component="p" className="text-body text-[var(--text-core)]">
        Are you sure you want to attempt to flee from this battle?
      </Typography>
      <Typography component="p" className="text-meta text-[var(--text-subtle)]">
        Note: Running will notify the DM, who will decide if you escape successfully based on abilities, held items, and speed.
      </Typography>
      <div className="flex justify-end gap-2 pt-2">
        <Button
          variant="ghost"
          onClick={onCancel}
          
        >
          Cancel
        </Button>
        <Button variant="primary"
          onClick={onConfirm}
          >
          Confirm Flee
        </Button>
      </div>
    </div>
  );
}
