import React from 'react';
import type { PokemonInstance, InventoryItem } from '../../schema';
import { NATURE_MODIFIERS } from '../../utils/constants';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';

interface PokemonInfoTabProps {
  pokemon: PokemonInstance;
  isPlayerView: boolean;
  nature: string;
  setNature: (val: string) => void;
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
  mintItems,
  abilityId,
  setAbilityId,
  abilityDesc,
  setConsumedItems
}) => {
  const natureInfo = NATURE_MODIFIERS[nature || 'Hardy'] || { up: 'none', down: 'none' };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <Card variant="surface" padding="md" className="flex flex-col justify-center" elevation={1}>
          <Typography variant="label" className="mb-1 block">Species</Typography>
          <Typography variant="h3" className="capitalize">{pokemon.name}</Typography>
        </Card>
        <Card variant="surface" padding="md" className="flex flex-col justify-center" elevation={1}>
          <Typography variant="label" className="mb-1 block">Original Trainer</Typography>
          <Typography variant="h4">{pokemon.original_trainer || 'Unknown'}</Typography>
        </Card>
        <Card variant="surface" padding="md" className="flex flex-col justify-center" elevation={1}>
          <Typography variant="label" className="mb-1 block">Height</Typography>
          <Typography variant="h4">{pokemon.height || '?'} m</Typography>
        </Card>
        <Card variant="surface" padding="md" className="flex flex-col justify-center" elevation={1}>
          <Typography variant="label" className="mb-1 block">Weight</Typography>
          <Typography variant="h4">{pokemon.weight || '?'} kg</Typography>
        </Card>
      </div>

      <Card variant="surface" padding="md" elevation={1}>
        <Typography variant="label" className="mb-1 flex justify-between block">
          <strong>Nature</strong>
        </Typography>
        {isPlayerView && mintItems.length === 0 ? (
          <Typography variant="h3" className="mb-1">{nature}</Typography>
        ) : (
          <Select
            value={nature}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('item:')) {
                const [, itemKey, newNature] = val.split(':');
                setNature(newNature);
                setConsumedItems(prev => ({ ...prev, [itemKey]: (prev[itemKey] || 0) + 1 }));
              } else {
                setNature(val);
              }
            }}
            className="mb-1"
          >
            <option value={nature}>Current: {nature}</option>
            {mintItems.length > 0 && (
              <optgroup label="Use Mint from Bag">
                {mintItems.map(item => {
                  const mintNature = item.name.split(' ')[0];
                  return (
                    <option key={item.id} value={`item:${item.id}:${mintNature}`}>
                      Use {item.name}
                    </option>
                  );
                })}
              </optgroup>
            )}
            {!isPlayerView && (
              <optgroup label="Manual Override">
                {Object.keys(NATURE_MODIFIERS).map(n => (
                  <option key={n} value={n}>
                    {n} (+{NATURE_MODIFIERS[n].up}, -{NATURE_MODIFIERS[n].down})
                  </option>
                ))}
              </optgroup>
            )}
          </Select>
        )}
        <Typography variant="caption" color="subtle" className="block">
          (+ <strong className="text-[var(--color-hp-high)] capitalize">{natureInfo.up}</strong>, - <strong className="text-[var(--color-hp-low)] capitalize">{natureInfo.down}</strong>)
        </Typography>
      </Card>

      <Card variant="surface" padding="md" elevation={1}>
        <Typography variant="label" className="mb-2 flex justify-between block">
          <strong>Ability {!isPlayerView && '(Editable)'}</strong>
        </Typography>
        {isPlayerView ? (
          <Typography variant="h3" className="capitalize mb-2">{abilityId.replace(/-/g, ' ')}</Typography>
        ) : (
          <Select 
            value={abilityId}
            onChange={(e) => setAbilityId(e.target.value)}
            className="capitalize mb-2"
          >
            {pokemon.available_abilities?.map(a => (
              <option key={a.name} value={a.name}>
                {a.name.replace(/-/g, ' ')} {a.is_hidden ? '(Hidden Ability)' : ''}
              </option>
            ))}
          </Select>
        )}
        {abilityDesc ? (
          <Typography variant="caption" color="subtle" className="italic block">{abilityDesc}</Typography>
        ) : (
          <Typography variant="caption" color="subtle" className="italic block">No description found.</Typography>
        )}
      </Card>
    </div>
  );
};
