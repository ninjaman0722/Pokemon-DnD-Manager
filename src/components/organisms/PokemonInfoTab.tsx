import React from 'react';
import type { PokemonInstance, InventoryItem } from '../../schema';
import { NATURE_MODIFIERS } from '../../utils/constants';
import { natureInfoOf } from '../../utils/pokemonUtils';
import { displayName } from '../../utils/slug';

const STAT_NAMES: Record<string, string> = { attack: 'Attack', defense: 'Defense', 'special-attack': 'Sp. Atk', 'special-defense': 'Sp. Def', speed: 'Speed', none: 'None' };
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';

interface PokemonInfoTabProps {
  pokemon: PokemonInstance;
  isPlayerView: boolean;
  nature: string;
  setNature: (val: string) => void;
  /** The nature whose stat effect applies after a mint ('' = the nature's own). */
  statNature?: string;
  setStatNature?: (val: string) => void;
  mintItems: InventoryItem[];
  abilityId: string;
  setAbilityId: (val: string) => void;
  abilityDesc: string;
  setConsumedItems: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}

export const PokemonInfoTab: React.FC<PokemonInfoTabProps> = ({
  pokemon,
  isPlayerView,
  nature,
  setNature,
  statNature = '',
  setStatNature = () => {},
  mintItems,
  abilityId,
  setAbilityId,
  abilityDesc,
  setConsumedItems
}) => {
  // A mint changes only the stat effect; the Pokémon keeps its nature (Bulbapedia "Mint", Gen 8+)
  const minted = !!statNature && statNature.toLowerCase() !== nature.toLowerCase();
  const natureInfo = natureInfoOf(minted ? statNature : nature);
  const statName = (k: string) => STAT_NAMES[k] || displayName(k);
  const natureEffect = natureInfo.up === 'none' ? 'No stat changes' : `Raises ${statName(natureInfo.up)} · Lowers ${statName(natureInfo.down)}`;
  const label = (text: string) => <Typography component="div" className="text-label uppercase text-[var(--text-subtle)] mb-1">{text}</Typography>;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-px rounded-control overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
        {[
          ['Species', displayName(pokemon.name)],
          ['Original trainer', pokemon.original_trainer || 'Unknown'],
          ['Height', `${pokemon.height || '?'} m`],
          ['Weight', `${pokemon.weight || '?'} kg`],
        ].map(([k, v]) => (
          <div key={k} className="p-card-sm min-w-0 bg-[var(--bg-panel)]">
            <Typography component="div" className="text-label uppercase text-[var(--text-subtle)]">{k}</Typography>
            <Typography component="div" className="text-body tabular-nums text-[var(--text-core)] truncate">{v}</Typography>
          </div>
        ))}
      </div>

      <section>
        {label('Nature')}
        {isPlayerView && mintItems.length === 0 ? (
          <Typography component="p" className="text-card text-[var(--text-core)]">{displayName(nature)}</Typography>
        ) : (
          <Select
            aria-label="Nature"
            value={nature}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('item:')) {
                const [, itemKey, newNature] = val.split(':');
                setStatNature(newNature);
                setConsumedItems(prev => ({ ...prev, [itemKey]: (prev[itemKey] || 0) + 1 }));
              } else {
                // The DM's override sets the nature itself (and its stat effect)
                setNature(val);
                setStatNature('');
              }
            }}
          >
            <option value={nature}>Current: {displayName(nature)}</option>
            {mintItems.length > 0 && (
              <optgroup label="Use a mint from the bag">
                {mintItems.map(item => {
                  const mintNature = displayName(String(item.id).replace(/-mint$/, ''));
                  return (
                    <option key={item.id} value={`item:${item.id}:${mintNature}`}>
                      Use {displayName(item.name)}
                    </option>
                  );
                })}
              </optgroup>
            )}
            {!isPlayerView && (
              <optgroup label="Manual override">
                {Object.keys(NATURE_MODIFIERS).map(n => (
                  <option key={n} value={n}>
                    {n} (+{statName(NATURE_MODIFIERS[n].up)}, -{statName(NATURE_MODIFIERS[n].down)})
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        )}
        {minted && (
          <Typography component="p" className="text-meta text-[var(--text-core)] mt-1">Stats follow a {displayName(statNature)} Mint</Typography>
        )}
        <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">{natureEffect}</Typography>
      </section>

      <section>
        {label('Ability')}
        {isPlayerView ? (
          <Typography component="p" className="text-card text-[var(--text-core)]">{displayName(abilityId)}</Typography>
        ) : (
          <Select aria-label="Ability" value={abilityId} onChange={(e) => setAbilityId(e.target.value)}>
            {pokemon.available_abilities?.map(a => (
              <option key={a.name} value={a.name}>
                {displayName(a.name)}{a.is_hidden ? ' (hidden ability)' : ''}
              </option>
            ))}
          </Select>
        )}
        <Typography component="p" className="text-body text-[var(--text-subtle)] mt-1">{abilityDesc || 'No description found.'}</Typography>
      </section>
    </div>
  );
};
