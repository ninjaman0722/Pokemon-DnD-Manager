import React from 'react';
import { X } from 'lucide-react';
import type { PokemonInstance } from '../../../../schema';
import { Sprite } from '../../../atoms/PokemonSprite';
import { Typography } from '../../../atoms/Typography';
import { Input } from '../../../atoms/Input';
import { Select } from '../../../atoms/Select';
import { NumberInput } from '../../../atoms/NumberInput';
import { Card } from '../../../atoms/Card';
import { Button } from '../../../atoms/Button';
import { showAlert } from '../../../../store/zustand/useDialogStore';
import { Slider } from '../../../atoms/Slider';
import AutocompleteInput from '../../../molecules/AutocompleteInput';
import { PokeballSelect } from '../../../molecules/PokeballSelect';
import { TypeBadge } from '../../../atoms/TypeBadge';
import { Tag } from '../../../atoms/Tag';
import { StatusTag } from '../../../atoms/StatusTag';
import { Checkbox } from '../../../atoms/Checkbox';
import { ItemSprite } from '../../../atoms/ItemSprite';
import { statusTagProps } from '../../../../utils/statusTag';
import { displayName, pokemonName } from '../../../../utils/slug';
import { useStatusOptions } from '../../../../hooks/useStatusOptions';

interface EditPokemonProfileProps {
  pokemon: PokemonInstance;
  isPlayerView: boolean;
  canEvolve: boolean;
  setIsEvolutionWizardOpen: (val: boolean) => void;
  onClose: () => void;

  nickname: string;
  setNickname: (val: string) => void;
  level: number;
  setLevel: (val: number) => void;
  friendship: number;
  setFriendship: (val: number) => void;
  gender: string;
  setGender: (val: any) => void;
  genderOptions: string[];
  isShiny: boolean;
  setIsShiny: (val: boolean) => void;
  pokeball: string;
  setPokeball: (val: string) => void;
  status: string;
  setStatus: (val: any) => void;
  heldItem: string;
  setHeldItem: (val: string) => void;
  currentHp: number;
  setCurrentHp: (val: number | ((prev: number) => number)) => void;
  currentStats: { hp: number;[key: string]: number };

  hpHealers: any[];
  statusCures: any[];
  allItems: string[];
  allItemsList: string[];
  consumedItems: Record<string, number>;
  setConsumedItems: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}

// Abbreviations of the official majors; a campaign status shows its name (useStatusOptions)
const STATUS_ABBR: Record<string, string> = { Burned: 'BRN', Frozen: 'FRZ', Paralyzed: 'PAR', Poisoned: 'PSN', 'Badly Poisoned': 'TOX', Asleep: 'SLP' };

/** Status picker: curing items from the bag, plus (DM only) a manual override. */
const StatusSelect: React.FC<{
  value: string;
  cures: any[];
  onChange: (status: string) => void;
  onUseItem: (itemKey: string) => void;
  allowManual?: boolean;
  /** Manual choices: the official majors and the campaign's own statuses. */
  manual?: string[];
}> = ({ value, cures, onChange, onUseItem, allowManual, manual = [] }) => (
  <Select
    value={value}
    onChange={(e) => {
      const val = e.target.value;
      if (val.startsWith('item:')) {
        const [, itemKey, newStatus] = val.split(':');
        onChange(newStatus);
        onUseItem(itemKey);
      } else if (allowManual) {
        onChange(val);
      }
    }}
    aria-label="Status"
  >
    <option value="None">Healthy</option>
    {value !== 'None' && <option value={value}>Current: {displayName(value)}</option>}
    {cures.length > 0 && (
      <optgroup label="Use a bag item">
        {cures.map(item => (
          <option key={item.id} value={`item:${item.id}:None`}>Use {item.name} (Heal)</option>
        ))}
      </optgroup>
    )}
    {allowManual && (
      <optgroup label="Manual override">
        {manual.filter(s => s !== 'Confused').map(s => <option key={s} value={s}>{displayName(s)}{STATUS_ABBR[s] ? ` (${STATUS_ABBR[s]})` : ''}</option>)}
      </optgroup>
    )}
  </Select>
);

export const EditPokemonProfile: React.FC<EditPokemonProfileProps> = ({
  pokemon, isPlayerView, canEvolve, setIsEvolutionWizardOpen, onClose,
  nickname, setNickname, level, setLevel, friendship, setFriendship,
  gender, setGender, genderOptions, isShiny, setIsShiny, pokeball, setPokeball, status, setStatus,
  heldItem, setHeldItem, currentHp, setCurrentHp, currentStats,
  hpHealers, statusCures, allItems, allItemsList, consumedItems, setConsumedItems
}) => {
  const manualStatuses = useStatusOptions(pokemon.campaign_id).all;
  const consumeItem = (key: string, delta = 1) => setConsumedItems(prev => ({ ...prev, [key]: (prev[key] || 0) + delta }));
  const hpColor = currentHp < currentStats.hp * 0.2 ? 'text-[var(--color-hp-low)]' : currentHp < currentStats.hp * 0.5 ? 'text-[var(--color-hp-med)]' : 'text-[var(--color-hp-high)]';
  const hpBg = currentHp < currentStats.hp * 0.2 ? 'var(--color-hp-low)' : currentHp < currentStats.hp * 0.5 ? 'var(--color-hp-med)' : 'var(--color-hp-high)';

  // Healing items from the bag (unchanged rules: revives only on a fainted Pokémon, the rest only on a conscious one)
  const applyHealer = (val: string) => {
    if (val) {
      const item = hpHealers.find(i => i.id === val);
      if (item) {
        let healAmount = 0;
        const name = item.name.toLowerCase();
        const desc = item.effect_text.toLowerCase();

        const isRevive = name.includes('revive') || desc.includes('revives');
        const isFainted = currentHp === 0;

        if (isFainted && !isRevive) {
          showAlert("This item cannot be used on a fainted Pokémon.", "Cannot Use Item");
          return;
        }
        if (!isFainted && isRevive) {
          showAlert("It had no effect. The Pokémon is not fainted.", "No Effect");
          return;
        }

        const healMatch = desc.match(/heals?\s*(\d+)\s*hp/i);

        if (isRevive) {
          healAmount = name.includes('max') || desc.includes('fully') ? currentStats.hp : Math.floor(currentStats.hp / 2);
        } else if (healMatch) {
          healAmount = parseInt(healMatch[1]);
        } else if (name.includes('potion')) healAmount = 20;
        else if (name.includes('super')) healAmount = 60;
        else if (name.includes('hyper')) healAmount = 120;

        if (name.includes('max') || name.includes('full restore') || desc.includes('fully restore')) {
          if (!isRevive) healAmount = 9999;
        }

        setCurrentHp(prev => Math.min(prev + healAmount, currentStats.hp));
        consumeItem(val);
      }
    }
  };

  const label = (text: string, htmlFor?: string) => (
    <label htmlFor={htmlFor} className="block mb-1"><Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">{text}</Typography></label>
  );
  const fainted = currentHp === 0;

  return (
    <div className="w-full md:w-1/3 bg-[var(--bg-panel)] md:border-r border-[var(--border-subtle)] flex flex-col shrink-0 max-w-full overflow-hidden">
      <div className="p-4 sm:p-5 flex-grow flex flex-col gap-4 [&>*]:shrink-0 md:overflow-y-auto overflow-x-hidden max-w-full border-b border-[var(--border-subtle)] md:border-b-0 custom-scrollbar">

        {/* Name row: ball, name, shiny, Evolve; the close button on phones (the modal hides its own) */}
        <div className="flex items-center gap-2 min-w-0">
          <ItemSprite id={pokeball} name={displayName(pokeball)} />
          <Typography component="h2" className="text-section text-[var(--text-core)] truncate flex-1 min-w-0">{pokemonName({ nickname, name: pokemon.name })}</Typography>
          {isShiny && <Typography component="span" className="text-meta text-star-400" aria-label="Shiny" title="Shiny">✦</Typography>}
          {canEvolve && (
            <Button variant="primary" size="sm" onClick={() => setIsEvolutionWizardOpen(true)}>Evolve</Button>
          )}
          <Button aria-label="Close" variant="ghost" onClick={onClose} className="md:hidden w-11 min-w-11 h-11 p-0 shrink-0">
            <X size={20} />
          </Button>
        </div>

        {/* Hero sprite well */}
        <div className="w-full aspect-square max-h-72 shrink-0 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <div className="size-full p-6 flex items-center justify-center">
            <Sprite url={pokemon.sprite_url} name={pokemon.name} isShiny={isShiny} gender={gender as any} isFainted={fainted} sprites={pokemon.sprites} slot="hero" className="size-full" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Tag className="tabular-nums">Lv {level}</Tag>
          {pokemon.types.map(t => <TypeBadge key={t} type={t} />)}
          {status && status !== 'None' && <StatusTag status={status} {...statusTagProps(status)} />}
          {fainted && <Tag className="text-[var(--color-danger)]">Fainted</Tag>}
        </div>

        {/* HP */}
        <Card variant="well" padding="md" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Typography component="span" className="text-label uppercase text-[var(--text-subtle)]">HP</Typography>
            <div className="flex items-center gap-1 tabular-nums">
              {isPlayerView ? (
                <Typography component="span" className={`text-card ${hpColor}`}>{currentHp}</Typography>
              ) : (
                <NumberInput min={0} max={currentStats.hp} value={currentHp} onChange={(val) => setCurrentHp(val)} compact
                  aria-label="Current HP" className={`w-20 text-center tabular-nums font-semibold ${hpColor}`} />
              )}
              <Typography component="span" className="text-body text-[var(--text-subtle)]">/ {currentStats.hp}</Typography>
            </div>
          </div>
          <Slider
            variant="bar"
            min={0}
            max={currentStats.hp}
            value={currentHp}
            onChange={(val) => !isPlayerView && setCurrentHp(val)}
            disabled={isPlayerView}
            color={hpBg}
            thickness={10}
            aria-label="Current HP"
          />
          {hpHealers.length > 0 && (
            <Select value="" aria-label="Use a healing item" onChange={(e) => { if (e.target.value) applyHealer(e.target.value); }}>
              <option value="">Use a healing item…</option>
              {hpHealers.map(item => (
                <option key={item.id} value={item.id}>
                  {displayName(item.name)} (x{item.quantity - (consumedItems[item.id] || 0)})
                </option>
              ))}
            </Select>
          )}
        </Card>

        {isPlayerView ? (
          <>
            <div>
              {label('Nickname', 'edit-nickname')}
              <Input id="edit-nickname" type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nickname" />
            </div>
            <div className="grid grid-cols-3 gap-px rounded-control overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
              {[
                ['Level', String(level)],
                ['Friendship', String(friendship)],
                ['Gender', gender === 'Male' ? '♂ Male' : gender === 'Female' ? '♀ Female' : 'Genderless'],
              ].map(([k, v]) => (
                <div key={k} className="p-card-sm min-w-0 bg-[var(--bg-panel)]">
                  <Typography component="div" className="text-label uppercase text-[var(--text-subtle)]">{k}</Typography>
                  <Typography component="div" className="text-body tabular-nums text-[var(--text-core)] truncate">{v}</Typography>
                </div>
              ))}
            </div>
            <div>
              {label('Status')}
              <StatusSelect value={status} cures={statusCures} onChange={setStatus} onUseItem={consumeItem} />
            </div>
            <div>
              {label('Held item')}
              <Select
                aria-label="Held item"
                value={heldItem && allItems.includes(heldItem) ? heldItem : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (heldItem && allItems.includes(heldItem) || heldItem === pokemon.held_item_id) {
                    consumeItem(heldItem, -1);
                  }
                  if (val) {
                    setHeldItem(val);
                    consumeItem(val);
                  } else {
                    setHeldItem('');
                  }
                }}
              >
                <option value="">Equip from bag…</option>
                {allItems.map(name => (
                  <option key={name} value={name}>{displayName(name)}</option>
                ))}
              </Select>
            </div>
          </>
        ) : (
          <>
            <div>
              {label('Nickname', 'edit-nickname')}
              <Input id="edit-nickname" type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                {label('Level')}
                <NumberInput min={1} max={100} value={level} onChange={(val) => setLevel(val)} aria-label="Level" className="tabular-nums w-full" compact />
              </div>
              <div className="min-w-0">
                {label('Friendship')}
                <NumberInput min={0} max={255} value={friendship} onChange={(val) => setFriendship(val)} aria-label="Friendship" className="tabular-nums w-full" compact />
              </div>
            </div>

            <div>
              {label('Gender')}
              <Select value={gender} onChange={(e) => setGender(e.target.value)} aria-label="Gender">
                {genderOptions.map(o => (
                  <option key={o} value={o}>
                    {o === 'Male' ? '♂ Male' : o === 'Female' ? '♀ Female' : 'N/A'}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              {label('Poké Ball')}
              <PokeballSelect value={pokeball} onChange={setPokeball} className="w-full" />
            </div>

            <label className="flex items-center gap-1 min-h-11 cursor-pointer">
              <Checkbox checked={isShiny} onChange={(e) => setIsShiny(e.target.checked)} inputProps={{ 'aria-label': 'Shiny Form' }} />
              <Typography component="span" className="text-body text-[var(--text-core)]">Shiny</Typography>
            </label>

            <div>
              {label('Status')}
              <StatusSelect value={status} cures={statusCures} onChange={setStatus} onUseItem={consumeItem} allowManual manual={manualStatuses} />
            </div>

            <div>
              {label('Held item')}
              <div className="flex flex-col gap-2">
                <Select
                  aria-label="Held item from the bag"
                  value={heldItem && allItems.includes(heldItem) ? heldItem : ''}
                  onChange={(e) => {
                    setHeldItem(e.target.value);
                  }}
                >
                  <option value="">Equip from bag…</option>
                  {allItems.map(name => (
                    <option key={name} value={name}>{displayName(name)}</option>
                  ))}
                </Select>
                <AutocompleteInput
                  value={heldItem}
                  idsOnly
                  onSelect={(val) => setHeldItem(val)}
                  placeholder="or type any item name (override)"
                  sourceList={allItemsList}
                  className="w-full"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};