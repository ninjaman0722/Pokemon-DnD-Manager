import React, { useState } from 'react';
import { X, Heart } from 'lucide-react';
import type { PokemonInstance } from '../../../../schema';
import { Sprite } from '../../../atoms/PokemonSprite';
import { Badge } from '../../../atoms/Badge';
import { Typography } from '../../../atoms/Typography';
import { Input } from '../../../atoms/Input';
import { Select } from '../../../atoms/Select';
import { NumberInput } from '../../../atoms/NumberInput';
import { Card } from '../../../atoms/Card';
import { TYPE_COLORS } from '../../../../utils/constants';
import { Button } from '../../../atoms/Button';
import { AlertModal } from '../../../atoms/AlertModal';
import { Slider } from '@mui/material';
import AutocompleteInput from '../../../molecules/AutocompleteInput';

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

export const EditPokemonProfile: React.FC<EditPokemonProfileProps> = ({
  pokemon, isPlayerView, canEvolve, setIsEvolutionWizardOpen, onClose,
  nickname, setNickname, level, setLevel, friendship, setFriendship,
  gender, setGender, genderOptions, isShiny, setIsShiny, pokeball, setPokeball, status, setStatus,
  heldItem, setHeldItem, currentHp, setCurrentHp, currentStats,
  hpHealers, statusCures, allItems, allItemsList, consumedItems, setConsumedItems
}) => {
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);

  const hpColor = currentHp < currentStats.hp * 0.2 ? 'text-[var(--color-hp-low)]' : currentHp < currentStats.hp * 0.5 ? 'text-[var(--color-hp-med)]' : 'text-[var(--color-hp-high)]';
  const hpBg = currentHp < currentStats.hp * 0.2 ? 'var(--color-hp-low)' : currentHp < currentStats.hp * 0.5 ? 'var(--color-hp-med)' : 'var(--color-hp-high)';

  return (
    <div className="w-full md:w-1/3 bg-[var(--bg-panel)] md:border-r border-[var(--border-subtle)] flex flex-col relative shrink-0 z-20 shadow-2xl max-w-full overflow-hidden">

      {/* Header Action / Shiny Indicator */}
      <div className="absolute top-4 right-4 z-20 flex gap-2">
        {canEvolve && (
          <Button variant="primary" size="sm" onClick={() => setIsEvolutionWizardOpen(true)}>
            Evolve
          </Button>
        )}
        <div className="w-8 h-8 rounded-full bg-white/20 p-1 flex items-center justify-center border border-white/20 shadow-lg backdrop-blur-md">
          <img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokeball}.png`} alt={pokeball} className="w-full h-full object-contain drop-shadow-md rendering-pixelated" onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
        </div>
        {isShiny && <Typography variant="body" as="span" className="text-xl sm:text-2xl drop-shadow-[var(--shadow-card)]" title="Shiny Pokemon">✨</Typography>}
      </div>

      {/* Mobile Close Button */}
      <div className="md:hidden absolute top-4 left-4 z-10">
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>

      <div className="p-6 flex-grow flex flex-col md:overflow-y-auto overflow-x-hidden max-w-full pt-14 md:pt-6 border-b border-[var(--border-subtle)] md:border-b-0">

        {/* Sprite & Badges */}
        <div className="relative w-full aspect-square bg-black/20 rounded-2xl border-2 border-dashed border-[var(--border-subtle)] mb-4 flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 pattern-dots opacity-5 text-white"></div>
          <div className="relative z-10 scale-[3]">
            <Sprite
              url={pokemon.sprite_url}
              name={pokemon.name}
              isShiny={isShiny}
              gender={gender as any}
              isFainted={currentHp === 0}
              sprites={pokemon.sprites}
              size="lg"
            />
          </div>
          <div className="absolute bottom-2 left-2 flex gap-1 z-20">
            {pokemon.types.map(t => (
              <Badge key={t} variant="type" color={TYPE_COLORS[t.toLowerCase()]}>
                {t}
              </Badge>
            ))}
          </div>
        </div>

        {/* Interactive HP Bar */}
        <Card variant="surface" padding="md" className="mb-6 relative" elevation={1}>
          {currentHp === 0 && (
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-[var(--color-hp-low)] text-white font-black px-4 py-1 rounded-lg transform -rotate-6 shadow-2xl z-30 tracking-widest text-sm"><Typography>FAINTED</Typography></div>
          )}
          <div className="flex justify-between items-center mb-4 px-1">
            <div className="flex items-center gap-2">
              <Typography variant="label">HP</Typography>
              <div className="flex items-center gap-1 font-mono">
                {isPlayerView ? (
                  <Typography variant="body" as="span" className={`text-xl sm:text-2xl font-black ${hpColor}`}>
                    {currentHp}
                  </Typography>
                ) : (
                  <NumberInput
                    min={0}
                    max={currentStats.hp}
                    value={currentHp}
                    onChange={(val) => setCurrentHp(val)}
                    compact
                    className={`w-20 font-black text-base ${hpColor}`}
                  />
                )}
                <Typography variant="body" as="span" className="opacity-50 ml-1 text-base font-bold">/{currentStats.hp}</Typography>
              </div>
              {hpHealers.length > 0 && (
                <Select
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      const item = hpHealers.find(i => i.id === val);
                      if (item) {
                        let healAmount = 0;
                        const name = item.name.toLowerCase();
                        const desc = item.effect_text.toLowerCase();

                        const isRevive = name.includes('revive') || desc.includes('revives');
                        const isFainted = currentHp === 0;

                        if (isFainted && !isRevive) {
                          setAlertModal({ isOpen: true, title: "Cannot Use Item", message: "This item cannot be used on a fainted Pokémon." });
                          return;
                        }
                        if (!isFainted && isRevive) {
                          setAlertModal({ isOpen: true, title: "No Effect", message: "It had no effect. The Pokémon is not fainted." });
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
                        setConsumedItems(prev => ({ ...prev, [val]: (prev[val] || 0) + 1 }));
                      }
                    }
                  }}
                  fullWidth={false}
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-core)] text-[10px] rounded px-1 py-0.5 focus:outline-none w-auto h-auto inline-block select-xs"
                >
                  <option value="">Use Item...</option>
                  {hpHealers.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} (x{item.quantity - (consumedItems[item.id] || 0)})
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </div>
          <Slider
            min={0}
            max={currentStats.hp}
            value={currentHp}
            onChange={(_, val) => !isPlayerView && setCurrentHp(val as number)}
            disabled={isPlayerView}
            sx={{
              color: hpBg,
              height: 10,
              padding: '10px 0',
              cursor: isPlayerView ? 'default' : 'ew-resize',
              '&:hover .MuiSlider-track, &:active .MuiSlider-track': {
                filter: isPlayerView ? 'none' : 'brightness(1.15)',
              },
              '& .MuiSlider-track': {
                border: 'none',
                backgroundColor: hpBg,
                borderRadius: 5,
                height: 10,
                transition: 'none !important',
                cursor: isPlayerView ? 'default' : 'ew-resize',
              },
              '& .MuiSlider-rail': {
                backgroundColor: 'rgba(0,0,0,0.4)',
                opacity: 1,
                borderRadius: 5,
                height: 10,
                cursor: isPlayerView ? 'default' : 'ew-resize',
              },
              '& .MuiSlider-thumb': {
                width: 16,
                height: 16,
                backgroundColor: 'transparent',
                border: 'none',
                boxShadow: 'none',
                transition: 'none !important',
                display: isPlayerView ? 'none' : 'flex',
                cursor: 'ew-resize',
                '&:hover, &.Mui-focusVisible, &.Mui-active': {
                  boxShadow: 'none',
                  backgroundColor: 'transparent',
                },
              },
              '&.Mui-disabled': {
                color: hpBg,
                '& .MuiSlider-track': {
                  backgroundColor: hpBg,
                  transition: 'none !important',
                },
                '& .MuiSlider-thumb': {
                  display: 'none',
                }
              }
            }}
          />
        </Card>
        {/* Profile Data */}
        {isPlayerView ? (
          <div className="space-y-4">
            <Card variant="surface" padding="md" elevation={1}>
              <div className="flex justify-between items-center mb-2">
                <Typography variant="label">Nickname</Typography>
                <div className="flex items-center gap-2">
                  {gender === 'Male' && <Typography variant="body" as="span" className="text-[var(--color-gender-male)] text-sm font-bold bg-[var(--bg-gender-male)] px-2 py-0.5 rounded">♂</Typography>}
                  {gender === 'Female' && <Typography variant="body" as="span" className="text-[var(--color-gender-female)] text-sm font-bold bg-[var(--bg-gender-female)] px-2 py-0.5 rounded">♀</Typography>}
                  {gender === 'Genderless' && <Typography variant="body" as="span" className="text-[var(--text-subtle)] text-xs font-bold bg-[var(--bg-raised)] px-2 py-0.5 rounded border border-[var(--border-subtle)]">N/A</Typography>}
                </div>
              </div>
              <Input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="text-lg font-bold capitalize mb-3"
                placeholder="Nickname..."
              />

              <div className="flex justify-between items-center opacity-70 font-mono text-sm border-t border-[var(--border-subtle)] pt-3">
                <Typography variant="body" as="span" className="font-bold">Level {level}</Typography>
                <Typography variant="body" as="span" title="Friendship" className="flex items-center gap-1 font-bold">
                  <Heart size={14} className="text-pink-500" /> {friendship}
                </Typography>
              </div>
            </Card>

            <Card variant="surface" padding="md" className="space-y-4" elevation={1}>
              <div>
                <Typography variant="label" className="mb-1 block">Status Condition</Typography>
                <Select
                  value={status}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('item:')) {
                      const [, itemKey, newStatus] = val.split(':');
                      setStatus(newStatus);
                      setConsumedItems(prev => ({ ...prev, [itemKey]: (prev[itemKey] || 0) + 1 }));
                    }
                  }}
                  className={`${status !== 'None' ? '!bg-[var(--color-status-brn)]/20 !border-[var(--color-status-brn)]/50 !text-[var(--color-status-brn)]' : ''}`}
                >
                  <option value="None">Healthy</option>
                  {status !== 'None' && <option value={status}>Current: {status}</option>}
                  {statusCures.length > 0 && (
                    <optgroup label="Use Trainer Item">
                      {statusCures.map(item => (
                        <option key={item.id} value={`item:${item.id}:None`}>Use {item.name} (Heal)</option>
                      ))}
                    </optgroup>
                  )}
                </Select>
              </div>

              <div>
                <Typography variant="label" className="mb-1 block">Held Item</Typography>
                <Select
                  value={heldItem && allItems.includes(heldItem.toLowerCase().replace(/\s/g, '-')) ? heldItem : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (heldItem && allItems.includes(heldItem.toLowerCase().replace(/\s/g, '-')) || heldItem === pokemon.held_item_id) {
                      const oldItemKey = heldItem.toLowerCase().replace(/\s/g, '-');
                      setConsumedItems(prev => ({ ...prev, [oldItemKey]: (prev[oldItemKey] || 0) - 1 }));
                    }
                    if (val) {
                      setHeldItem(val);
                      setConsumedItems(prev => ({ ...prev, [val]: (prev[val] || 0) + 1 }));
                    } else {
                      setHeldItem('');
                    }
                  }}
                  className="capitalize"
                >
                  <option value="">Equip from Bag...</option>
                  {allItems.map(name => (
                    <option key={name} value={name.toLowerCase().replace(/\s/g, '-')}>{name}</option>
                  ))}
                </Select>
              </div>
            </Card>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Typography variant="label" className="mb-1 block">Nickname</Typography>
              <Input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="text-xl font-bold capitalize"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0">
                <Typography variant="label" className="mb-1 block">Level</Typography>
                <NumberInput
                  min={1} max={100}
                  value={level}
                  onChange={(val) => setLevel(val)}
                  className="font-mono font-bold w-full"
                  compact
                />
              </div>
              <div className="min-w-0">
                <Typography variant="label" className="mb-1 block" title="Friendship / Happiness">Friend.</Typography>
                <NumberInput
                  min={0} max={255}
                  value={friendship}
                  onChange={(val) => setFriendship(val)}
                  className="font-mono font-bold w-full"
                  compact
                />
              </div>
              <div className="min-w-0">
                <Typography variant="label" className="mb-1 block">Gender</Typography>
                <Select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="font-bold w-full"
                >
                  {genderOptions.map(o => (
                    <option key={o} value={o}>
                      {o === 'Male' ? '♂ Male' : o === 'Female' ? '♀ Female' : 'N/A'}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <Typography variant="label" className="mb-1 block">Pokéball</Typography>
                <Select value={pokeball} onChange={e => setPokeball(e.target.value)} className="font-bold w-full">
                  <option value="poke-ball">Poké Ball</option>
                  <option value="great-ball">Great Ball</option>
                  <option value="ultra-ball">Ultra Ball</option>
                  <option value="master-ball">Master Ball</option>
                  <option value="premier-ball">Premier Ball</option>
                  <option value="heal-ball">Heal Ball</option>
                  <option value="net-ball">Net Ball</option>
                  <option value="nest-ball">Nest Ball</option>
                  <option value="dive-ball">Dive Ball</option>
                  <option value="dusk-ball">Dusk Ball</option>
                  <option value="timer-ball">Timer Ball</option>
                  <option value="quick-ball">Quick Ball</option>
                  <option value="repeat-ball">Repeat Ball</option>
                  <option value="luxury-ball">Luxury Ball</option>
                  <option value="cherish-ball">Cherish Ball</option>
                </Select>
              </div>
              <div className="flex items-center pt-1 pb-1">
                <label className="flex items-center gap-3 cursor-pointer group select-none">
                  <input
                    type="checkbox"
                    checked={isShiny}
                    onChange={(e) => setIsShiny(e.target.checked)}
                    className="sr-only peer"
                    aria-label="Shiny Form"
                  />
                  <div className={`w-10 h-6 rounded-full relative border shrink-0 transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-yellow-400 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg-surface)] peer-focus:ring-2 peer-focus:ring-yellow-400/50 peer-focus:outline-none focus-visible:outline-none ${isShiny ? 'bg-yellow-400 border-yellow-500/80 shadow-[var(--shadow-card)]' : 'bg-[var(--bg-raised)] border-[var(--border-subtle)]/80'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white absolute top-[3px] left-[3px] transition-transform duration-300 shadow-sm ${isShiny ? 'translate-x-4' : 'translate-x-0'}`} />
                  </div>
                  <Typography variant="label" className="group-hover:text-yellow-400 transition-colors whitespace-nowrap">Shiny Form</Typography>
                </label>
              </div>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Status Condition</Typography>
              <Select
                value={status}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('item:')) {
                    const [, itemKey, newStatus] = val.split(':');
                    setStatus(newStatus);
                    setConsumedItems(prev => ({ ...prev, [itemKey]: (prev[itemKey] || 0) + 1 }));
                  } else {
                    setStatus(val);
                  }
                }}
                className={`${status !== 'None' ? '!bg-[var(--color-status-brn)]/20 !border-[var(--color-status-brn)]/50 !text-[var(--color-status-brn)]' : ''}`}
              >
                <option value="None">Healthy</option>
                {status !== 'None' && <option value={status}>Current: {status}</option>}
                {statusCures.length > 0 && (
                  <optgroup label="Use Trainer Item">
                    {statusCures.map(item => (
                      <option key={item.id} value={`item:${item.id}:None`}>Use {item.name} (Heal)</option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Manual Override">
                  <option value="Burned">Burned (BRN)</option>
                  <option value="Frozen">Frozen (FRZ)</option>
                  <option value="Paralyzed">Paralyzed (PAR)</option>
                  <option value="Poisoned">Poisoned (PSN)</option>
                  <option value="Badly Poisoned">Badly Poisoned (TOX)</option>
                  <option value="Asleep">Asleep (SLP)</option>
                </optgroup>
              </Select>
            </div>

            <div>
              <Typography variant="label" className="mb-1 block">Held Item</Typography>
              <div className="flex flex-col gap-2">
                <Select
                  value={heldItem && allItems.includes(heldItem.toLowerCase().replace(/\s/g, '-')) ? heldItem : ''}
                  onChange={(e) => {
                    setHeldItem(e.target.value);
                  }}
                  className="capitalize"
                >
                  <option value="">Equip from Bag...</option>
                  {allItems.map(name => (
                    <option key={name} value={name.toLowerCase().replace(/\s/g, '-')}>{name}</option>
                  ))}
                </Select>
                <AutocompleteInput
                  value={heldItem}
                  onChange={(val) => setHeldItem(val)}
                  onSelect={(val) => {
                    const slugified = val.toLowerCase().trim().replace(/\s+/g, '-');
                    setHeldItem(slugified);
                  }}
                  placeholder="or type any item name (override)"
                  sourceList={allItemsList}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-[var(--color-primary)] text-sm capitalize"
                />
              </div>
            </div>


          </div>
        )}
      </div>

      {alertModal && (
        <AlertModal
          isOpen={alertModal.isOpen}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          message={alertModal.message}
        />
      )}
    </div>
  );
};