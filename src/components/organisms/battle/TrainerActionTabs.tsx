// The tabs of a trainer's command modal (TrainerBattlePanel): Fight (move picker), Party (switch), Bag (items), Run.
import { useState, type ReactNode } from 'react';
import { Button } from '../../atoms/Button';
import { Sprite } from '../../atoms/PokemonSprite';
import { ItemSprite } from '../../atoms/ItemSprite';
import { Typography } from '../../atoms/Typography';
import type { PokemonInstance, Trainer } from '../../../schema';
import { transformationOption } from '../../../engine/transformations';
import { bagItemPicksMove, isBagItem, movePPList } from '../../../engine/bagItems';
import { disabledMoveReason, usableMoves, type BattleCombatant as Combatant } from '../../../engine/battleSetup';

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
          className={`w-full min-h-[44px] rounded-xl border-2 text-xs font-black uppercase tracking-widest cursor-pointer transition-colors ${transformOn ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)]' : 'border-[var(--color-primary)]/50 text-[var(--color-primary)]'}`}
        >
          {transformOn ? `✓ ${transformationOption(pkmn, session)!.label} this turn` : transformationOption(pkmn, session)!.label}
        </button>
      )}
      <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
        Select a Move:
      </Typography>
      <div className="grid grid-cols-1 gap-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {usableMoves(pkmn).map((m) => {
          const detail = pkmn.moves_details?.[m];

          // PS onDisableMove: choice lock, Disable, Taunt, Throat Chop, Heal Block, Assault Vest
          const blockedBy = disabledMoveReason(pkmn, m, detail);
          const isLocked = !!blockedBy;

          return (
            <Button
              key={m}
              variant="action"
              size="sm"
              disabled={isLoadingMove || isLocked}
              onClick={() => onPickMove(m)}
              className={`w-full flex flex-col items-start gap-1 p-3 h-auto text-left cursor-pointer border rounded-xl transition-all ${
                isLocked 
                  ? 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 opacity-60 cursor-not-allowed' 
                  : 'border-[var(--border-subtle)] hover:border-highlight-500/50 bg-[var(--bg-panel)]/40 hover:bg-[var(--bg-surface)]/40'
              }`}
            >
              <div className="flex justify-between items-center w-full">
                <Typography component="span" className="font-bold capitalize text-sm text-[var(--text-core)] flex items-center gap-1">
                  {detail?.name || m.replace(/-/g, ' ')} {isLocked && <strong className="text-[var(--color-danger)] text-xs font-normal">🔒 {blockedBy}</strong>}
                </Typography>
                {detail && (
                  <Typography component="span" className="text-[10px] font-black uppercase px-2 py-0.5 rounded border tracking-widest bg-[var(--bg-surface)]/20 text-[var(--text-core)] border-[var(--border-subtle)]/30">
                    {detail.type}
                  </Typography>
                )}
              </div>
              {detail && (
                <div className="flex gap-4 text-[10px] text-[var(--text-core)] font-mono mt-0.5">
                  <Typography component="span">BP: <strong className="text-[var(--text-core)] font-bold">{detail.power ?? '—'}</strong></Typography>
                  <Typography component="span">Acc: <strong className="text-[var(--text-core)] font-bold">{detail.accuracy ? `${detail.accuracy}%` : '—'}</strong></Typography>
                  <Typography component="span">PP: <strong className="text-[var(--text-core)] font-bold">{detail.pp ?? '—'}</strong></Typography>
                </div>
              )}
            </Button>
          );
        })}
        {usableMoves(pkmn).length === 0 && (
          <Typography variant="body" color="subtle" className="italic py-4 text-center block text-xs">
            No moves assigned to this Pokémon.
          </Typography>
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
      <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
        Party Pokémon:
      </Typography>
      <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {party.map((p) => {
          const isActiveOnField = activePokemonIds.includes(p.id);
          const isFaint = p.current_hp === 0;

          return (
            <div
              key={p.id}
              className="flex justify-between items-center p-3 bg-[var(--bg-panel)]/40 border border-[var(--border-subtle)] rounded-xl gap-4 flex-wrap"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-subtle)]/50 flex items-center justify-center shrink-0">
                  <Sprite url={p.sprite_url} name={p.name} sprites={p.sprites} slot="icon" />
                </div>
                <div className="min-w-0">
                  <Typography component="span" className="capitalize font-bold text-xs leading-none truncate block mb-1">
                    {p.name}
                  </Typography>
                  <Typography component="span" color="subtle" className="text-[10px] font-mono block leading-none">
                    HP: {p.current_hp}/{p.max_hp}
                  </Typography>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                {isActiveOnField ? (
                  <Typography component="span" className="text-[10px] font-black text-[var(--text-core)] bg-[var(--color-success)]/20 border border-[var(--color-success)] px-2 py-1 rounded uppercase tracking-wider">
                    ON FIELD
                  </Typography>
                ) : isFaint ? (
                  <Typography component="span" className="text-[10px] font-black text-[var(--text-core)] bg-[var(--color-danger)]/20 border border-[var(--color-danger)] px-2 py-1 rounded uppercase tracking-wider">
                    FAINTED
                  </Typography>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onSwitchIn(p.id)}
                    className="text-xs font-bold px-3 uppercase tracking-wider"
                  >
                    Switch In
                  </Button>
                )}

                {onSummary && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onSummary(p.id)}
                    className="text-xs font-bold px-2 text-[var(--color-primary)] hover:underline"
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
    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1 mb-2">
      <Typography variant="body" className="text-sm font-bold">{text}</Typography>
      <Button variant="ghost" size="sm" onClick={onBack} className="text-xs font-bold min-h-11 px-3">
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
              <Typography component="span" className="capitalize font-bold text-xs truncate">{m.name.replace(/-/g, ' ')}</Typography>
              <Typography component="span" className="text-xs font-mono shrink-0">PP {m.pp ?? '—'}/{m.max ?? '—'}</Typography>
            </Button>
          ))}
          {movePPList(forMon).length === 0 && (
            <Typography variant="body" color="subtle" className="italic py-4 text-center block text-xs">No moves known.</Typography>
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
              <Typography component="span" className="capitalize font-bold text-xs truncate">{p.name || p.species_id}</Typography>
              <Typography component="span" className="text-xs font-mono shrink-0">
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
      <Typography variant="label" color="subtle" className="text-xs block font-bold border-b border-[var(--border-subtle)] pb-1 mb-2">
        Trainer Inventory:
      </Typography>
      <div className="space-y-2 max-h-[18.75rem] overflow-y-auto pr-1 custom-scrollbar">
        {items.map((item: any) => (
          <div
            key={item.key}
            className="flex justify-between items-center p-3 bg-[var(--bg-panel)]/40 border border-[var(--border-subtle)] rounded-xl gap-4"
          >
            <div className="flex items-center gap-2 min-w-0">
              {item.sprite_url ? (
                <img src={item.sprite_url} alt={item.name} className="w-8 h-8 object-contain shrink-0 rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
              ) : (
                <ItemSprite id={item.id} name={item.name} size="sm" />
              )}
              <div className="min-w-0">
                <Typography component="span" className="capitalize font-bold text-xs truncate block mb-0.5">
                  {item.name} <strong className="text-xs text-[var(--text-core)] font-mono normal-case">×{item.quantity}</strong>
                </Typography>
                <Typography component="span" className="text-xs text-[var(--text-core)] block leading-tight line-clamp-2">
                  {item.effect_text || 'No effect text.'}
                </Typography>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setPicked({ id: item.key, name: item.name })}
              className="text-xs font-bold px-3 uppercase tracking-wider shrink-0 min-h-11"
            >
              Use
            </Button>
          </div>
        ))}
        {items.length === 0 && (
          <Typography variant="body" color="subtle" className="italic py-4 text-center block text-xs">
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
    <div className="text-center py-4 space-y-4">
      <Typography variant="body" className="text-sm">
        Are you sure you want to attempt to flee from this battle?
      </Typography>
      <Typography variant="caption" color="subtle" className="leading-normal block max-w-xs mx-auto">
        Note: Running will notify the DM, who will decide if you escape successfully based on abilities, held items, and speed.
      </Typography>
      <div className="flex justify-center gap-3 pt-2">
        <Button
          variant="ghost"
          onClick={onCancel}
          className="text-xs px-4 py-2"
        >
          Cancel
        </Button>
        <Button variant="primary"
          onClick={onConfirm}
          className="text-xs px-5 py-2 font-bold uppercase tracking-wider">
          Confirm Flee 🏃
        </Button>
      </div>
    </div>
  );
}
