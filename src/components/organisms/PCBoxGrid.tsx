import React, { useState, useEffect } from 'react';
import { useDragStore } from '../../store/zustand/useDragStore';
import { Sprite } from '../atoms/PokemonSprite';
import type { PokemonInstance, Trainer, WallpaperDesign, PCBox } from '../../schema';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { showAlert, showConfirm } from '../../store/zustand/useDialogStore';
import { usePokemonSlotMove } from '../../hooks/usePokemonSlotMove';
import {
  ChevronLeft, ChevronRight, Plus, Edit2, Check,
  ArrowUpDown, Copy, Trash2, Paintbrush, ArrowDown, Star, Heart, Skull, Trophy
} from 'lucide-react';
import { ItemSprite } from '../atoms/ItemSprite';
import { SectionHeader } from '../molecules/PageHeader';
import { setSlotDragImage } from '../../utils/dragImage';
import { pokemonName } from '../../utils/slug';
import { PCBoxPaintbrushToolbar } from '../molecules/PCBoxPaintbrushToolbar';
import { PCBoxWallpaperDesigner } from './pcbox/PCBoxWallpaperDesigner';
import { PCBoxSortWizard } from './pcbox/PCBoxSortWizard';
import { PCBoxGroupBar } from './pcbox/PCBoxGroupBar';
import { BASE_COLORS, SLOT_COLORS } from './pcbox/wallpaperOptions';
import { usePCBoxGroup } from '../../hooks/usePCBoxGroup';
import { sortBoxes, type BoxSortKey } from '../../utils/pcBoxSort';

interface PCBoxGridProps {
  trainer: Trainer;
  allPokemon: PokemonInstance[];
  onTrainerUpdate: (updates: Partial<Trainer>) => Promise<void>;
}


const BADGE_ICONS: Record<string, React.ReactNode> = {
  star: <Star size={12} className="text-star-400 fill-current" />,
  heart: <Heart size={12} className="text-alert-500 fill-current" />,
  skull: <Skull size={12} className="text-[var(--text-core)]" />,
  trophy: <Trophy size={12} className="text-highlight-400" />,
};

const textureStyle = (textureId: string, colorId: string): React.CSSProperties => {
  const c = ['pink', 'blue', 'red'].includes(colorId) ? `var(--texture-${colorId})` : 'var(--texture-default)';
  if (textureId === 'dots') return { backgroundImage: `radial-gradient(${c} 1px, transparent 0)`, backgroundSize: '16px 16px' };
  if (textureId === 'stripes') return { backgroundImage: `linear-gradient(45deg, ${c} 25%, transparent 25%, transparent 50%, ${c} 50%, ${c} 75%, transparent 75%, transparent)`, backgroundSize: '20px 20px' };
  if (textureId === 'grid') return { backgroundImage: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, backgroundSize: '20px 20px' };
  return {};
};

/** The Cyber Brackets style: four 1px corner marks in the current border colour. */
const Brackets: React.FC<{ size: string }> = ({ size }) => (
  <div className="absolute inset-0 pointer-events-none border-inherit" aria-hidden="true">
    <div className={`absolute ${size} border-t border-l border-inherit`} style={{ top: 4, left: 4 }} />
    <div className={`absolute ${size} border-t border-r border-inherit`} style={{ top: 4, right: 4 }} />
    <div className={`absolute ${size} border-b border-l border-inherit`} style={{ bottom: 4, left: 4 }} />
    <div className={`absolute ${size} border-b border-r border-inherit`} style={{ bottom: 4, right: 4 }} />
  </div>
);

type SlotPaint = { color: string; texture: string; style: string; badge?: string };

interface BoxSlotProps {
  pokemon: PokemonInstance | null | undefined;
  /** A Pokémon is picked up and this slot is empty: it can take it. */
  target: boolean;
  held: boolean;
  selected: boolean;
  paint?: SlotPaint;
  painting: boolean;
  shuffling: boolean;
  /** Multi-select: show the checkbox / the drop hint. */
  groupActive: boolean;
  groupHasSelection: boolean;
  draggable: boolean;
  onActivate: () => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onDropHere: () => void;
}

/**
 * One PC box or party cell (SYSTEM.md §1, §9): a filled cell is a panel-coloured well with the tile sprite; an
 * empty cell is a quiet dashed outline. Selection and drop targets use the primary border, never a glow.
 */
const BoxSlot: React.FC<BoxSlotProps> = ({
  pokemon: p, target, held, selected, paint, painting, shuffling, groupActive, groupHasSelection, draggable,
  onActivate, onDragStart, onDragEnd, onDropHere,
}) => {
  const tint = paint ? SLOT_COLORS[paint.color] ?? SLOT_COLORS.default : null;
  const look = selected || target
    ? 'border-[var(--color-primary)] bg-[var(--bg-raised)]'
    : tint
      ? `${tint.bg} ${paint!.style === 'solid' ? 'border-[var(--border-subtle)]' : tint.border} ${paint!.style === 'glow' ? `ring-2 ${tint.ring}` : ''}`
      : p
        ? 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]'
        : 'border-dashed border-[var(--border-subtle)] hover:bg-[var(--bg-raised)]';
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={p ? pokemonName(p) : 'Empty slot'}
      aria-pressed={groupActive && p ? selected : undefined}
      onClick={onActivate}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onActivate(); } }}
      draggable={draggable}
      onDragStart={draggable ? onDragStart : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      onDragOver={(e) => { if (target || p) e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); onDropHere(); }}
      className={`group relative w-full aspect-square rounded-control border cursor-pointer select-none overflow-hidden transition-[background-color,border-color,opacity] duration-200
        ${look} ${held ? 'opacity-40 border-dashed' : ''} ${shuffling ? 'opacity-25' : ''} ${painting ? 'cursor-crosshair hover:border-[var(--color-primary)]' : ''}`}
    >
      {paint && paint.texture !== 'none' && (
        <div className="absolute inset-0 pointer-events-none opacity-60" style={textureStyle(paint.texture, paint.color)} />
      )}
      {paint?.style === 'cyber' && <Brackets size="w-2 h-2" />}
      {paint?.badge && BADGE_ICONS[paint.badge] && (
        <div className="absolute top-1 right-1 size-5 rounded-chip bg-[var(--bg-panel)] border border-[var(--border-subtle)] flex items-center justify-center z-20" title={`Slot badge: ${paint.badge}`}>
          {BADGE_ICONS[paint.badge]}
        </div>
      )}

      <div className="absolute inset-0 flex items-center justify-center p-1 z-10">
        {p && (
          <Sprite
            url={p.sprite_url}
            name={p.name}
            isShiny={p.is_shiny}
            gender={p.gender}
            isFainted={p.current_hp === 0}
            sprites={p.sprites}
            slot="tile"
          />
        )}
      </div>
      {p?.held_item_id && (
        <div className="absolute bottom-0.5 right-0.5 z-20">
          <ItemSprite id={p.held_item_id} name={`Holding ${p.held_item_id.replace(/-/g, ' ')}`} size="sm" />
        </div>
      )}

      {groupActive && p && (
        <div className={`absolute top-1 left-1 size-5 rounded-chip border flex items-center justify-center z-20 ${selected ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-on-primary)]' : 'bg-[var(--bg-panel)] border-[var(--border-subtle)]'}`}>
          {selected && <Check size={12} strokeWidth={3} />}
        </div>
      )}
      {groupActive && !p && groupHasSelection && (
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity z-20">
          <ArrowDown size={16} className="text-[var(--color-primary)]" />
        </div>
      )}
    </div>
  );
};

export const PCBoxGrid: React.FC<PCBoxGridProps> = ({ trainer, allPokemon, onTrainerUpdate }) => {
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const setHeldPokemon = useDragStore((state) => state.setHeldPokemon);

  const [currentBoxIndex, setCurrentBoxIndex] = useState(0);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');

  // Custom states for the new upgrades
  const [boxWallpaperDesign, setBoxWallpaperDesign] = useState<WallpaperDesign>({
    color: 'default',
    texture: 'none',
    style: 'solid'
  });


  // Modals visibility
  const [showSortWizard, setShowSortWizard] = useState(false);
  const [showWallpaperDesigner, setShowWallpaperDesigner] = useState(false);
  const [showResetDropdown, setShowResetDropdown] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);

  // Sorting selections

  // Unified PC Box Design Studio Draft State
  const [tempBoxDesign, setTempBoxDesign] = useState<WallpaperDesign>({
    color: 'default',
    texture: 'none',
    style: 'solid',
    slots: {}
  });

  // Paintbrush selections
  const [paintbrushActive, setPaintbrushActive] = useState(false);
  const [paintColor, setPaintColor] = useState('default');
  const [paintTexture, setPaintTexture] = useState('none');
  const [paintStyle, setPaintStyle] = useState('solid');
  const [paintBadge, setPaintBadge] = useState('none');

  // Ensure we always have at least one box
  const boxes: PCBox[] = trainer.pc_boxes?.length > 0 ? trainer.pc_boxes : [{ boxID: 'default', boxName: 'Box 1', pokemon: Array(30).fill(null) }];
  const moveSlot = usePokemonSlotMove({ ...trainer, pc_boxes: boxes }, allPokemon, onTrainerUpdate);
  const group = usePCBoxGroup(boxes, currentBoxIndex, onTrainerUpdate);
  const currentBox = boxes[currentBoxIndex] || boxes[0];
  const slots = Array.from({ length: 30 }).map((_, i) => currentBox.pokemon[i] || null);

  // Keyboard Escape Key trapping for all active modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSortWizard(false);
        setShowWallpaperDesigner(false);
        setShowResetDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Synchronize wallpaper selection when changing active boxes or currentBox.wallpaper updates
  useEffect(() => {
    if (currentBox) {
      setBoxWallpaperDesign(currentBox.wallpaper || { color: 'default', texture: 'none', style: 'solid', slots: {} });
    }
  }, [currentBoxIndex, currentBox?.boxID, currentBox?.wallpaper]);

  /** Saves the current box's wallpaper design on the trainer. */
  const saveWallpaper = async (design: any) => {
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = design;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
  };

  /** Shows a design in the designer and saves it. */
  const previewAndSave = async (design: any) => {
    setTempBoxDesign(design);
    await saveWallpaper(design);
  };

  const handleResetBoxWallpaper = async () => {
    const nextDesign = {
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: tempBoxDesign.slots || {}
    };
    await previewAndSave(nextDesign);
  };

  const handleResetEntireBox = async () => {
    const nextDesign = {
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: {}
    };
    await previewAndSave(nextDesign);
  };

  const handleApplyWallpaperDesign = async () => {
    setBoxWallpaperDesign(tempBoxDesign);
    await saveWallpaper(tempBoxDesign);
    setPaintbrushActive(false);
    setShowWallpaperDesigner(false);
  };

  const handlePaintSlot = async (index: number) => {
    const nextDesign = structuredClone(tempBoxDesign);
    if (!nextDesign.slots) {
      nextDesign.slots = {};
    }

    if (paintColor === 'default' && paintTexture === 'none' && paintStyle === 'solid' && paintBadge === 'none') {
      // Revert/erase this specific slot's customizations
      delete nextDesign.slots[index];
    } else {
      nextDesign.slots[index] = {
        color: paintColor,
        texture: paintTexture,
        style: paintStyle,
        badge: paintBadge === 'none' ? undefined : paintBadge
      };
    }

    await previewAndSave(nextDesign);
  };

  const handleClearPaintedSlots = async () => {
    const nextDesign = {
      ...tempBoxDesign,
      slots: {}
    };
    await previewAndSave(nextDesign);
  };

  const handleOpenWallpaperDesigner = () => {
    setTempBoxDesign(structuredClone(boxWallpaperDesign));
    setShowWallpaperDesigner(true);
  };

  const handleCancelCustomization = async () => {
    const hasUnsavedChanges = JSON.stringify(tempBoxDesign) !== JSON.stringify(boxWallpaperDesign);
    if (hasUnsavedChanges && !await showConfirm(
      "Are you sure you want to discard your unsaved PC Box customizations? Exiting now will lose all temporary wallpaper edits and slot paintbrush changes.",
      { title: "Discard Unsaved Design Changes?", confirmText: "Discard Changes", cancelText: "Keep Editing", isDangerous: true },
    )) return;
    setPaintbrushActive(false);
    setShowWallpaperDesigner(false);
  };

  const handleExecuteSortWizard = async (boxIds: string[], key: BoxSortKey) => {
    if (boxIds.length === 0) {
      showAlert("Please select at least one box to sort.", "No Boxes Selected");
      return;
    }
    const newBoxes = sortBoxes(boxes, boxIds, key, allPokemon);

    setIsShuffling(true);

    setTimeout(async () => {
      try {
        await onTrainerUpdate({ pc_boxes: newBoxes });
        setShowSortWizard(false);
      } catch (e) {
        console.error("Failed to execute sort wizard", e);
      } finally {
        setIsShuffling(false);
      }
    }, 300);
  };

  // --- PERSISTENT Cross-Box Fill-and-Drop Operations ---
  const handleSlotClick = async (destinationType: 'BOX' | 'ROSTER', index: number) => {
    if (paintbrushActive && destinationType === 'BOX') {
      handlePaintSlot(index);
      return;
    }

    // Multi-select: clicking a Pokémon toggles it, clicking an empty slot drops the group there.
    if (group.active && destinationType === 'BOX') {
      const pId = slots[index];
      if (pId) group.toggle(pId, index);
      else await group.fillAndDrop(index);
      return;
    }

    await moveSlot(destinationType === 'BOX' ? { type: 'BOX', index, boxId: currentBox.boxID } : { type: 'ROSTER', index });
  };

  const handleAddBox = async () => {
    const newBoxes = [
      ...boxes,
      { boxID: crypto.randomUUID(), boxName: `Box ${boxes.length + 1}`, pokemon: Array(30).fill(null) }
    ];
    await onTrainerUpdate({ pc_boxes: newBoxes });
    setCurrentBoxIndex(newBoxes.length - 1);
  };

  const handleDeleteBox = async () => {
    if (boxes.length <= 1) return;

    // Safety check: is it empty?
    const isEmpty = currentBox.pokemon.every(id => id === null);
    if (!isEmpty) {
      showAlert("You can only delete a box if it is completely empty of Pokémon.", "Box Not Empty");
      return;
    }

    const newBoxes = boxes.filter((_, idx) => idx !== currentBoxIndex);
    const nextIndex = Math.max(0, currentBoxIndex - 1);

    await onTrainerUpdate({ pc_boxes: newBoxes });
    setCurrentBoxIndex(nextIndex);
  };

  const handleSaveBoxName = async () => {
    if (editNameValue.trim() === '') return;
    const newBoxes = structuredClone(boxes);
    newBoxes[currentBoxIndex].boxName = editNameValue;
    await onTrainerUpdate({ pc_boxes: newBoxes });
    setIsEditingName(false);
  };

  // --- WALLPAPER ---
  const isCustomizing = showWallpaperDesigner || paintbrushActive;
  const previewColorId = isCustomizing ? tempBoxDesign.color : boxWallpaperDesign.color;
  const previewTextureId = isCustomizing ? tempBoxDesign.texture : boxWallpaperDesign.texture;
  const previewStyleId = isCustomizing ? tempBoxDesign.style : boxWallpaperDesign.style;
  const activeColor = BASE_COLORS.find(c => c.id === previewColorId) || BASE_COLORS[0];
  const boxStyleClass = previewStyleId === 'glow' ? `ring-2 ${(SLOT_COLORS[previewColorId] ?? SLOT_COLORS.default).ring}` : '';

  // Native drag goes through the same handler as tap-to-move (pick up on drag start, place on drop), like the party tiles.
  const canDrag = !paintbrushActive && !group.active;
  const slotDrag = (destinationType: 'BOX' | 'ROSTER', index: number) => ({
    onDragStart: (e: React.DragEvent<HTMLDivElement>) => {
      setSlotDragImage(e, e.currentTarget);
      if (!useDragStore.getState().heldPokemon) handleSlotClick(destinationType, index);
    },
    onDragEnd: () => setHeldPokemon(null),
    onDropHere: () => { if (useDragStore.getState().heldPokemon) handleSlotClick(destinationType, index); },
  });

  const iconButton = 'w-11 min-w-11 px-0';

  return (
    <div className="flex flex-col gap-4">

      {/* 1. Box navigation and tools */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <Button variant="ghost" size="sm" className={iconButton} aria-label="Previous box" disabled={currentBoxIndex === 0}
            onClick={() => setCurrentBoxIndex(Math.max(0, currentBoxIndex - 1))}>
            <ChevronLeft size={20} />
          </Button>
          {isEditingName ? (
            <div className="flex items-center gap-2">
              <Input
                aria-label="Box name"
                value={editNameValue}
                onChange={e => setEditNameValue(e.target.value)}
                className="w-40"
                autoFocus
                onKeyDown={e => e.key === 'Enter' && handleSaveBoxName()}
              />
              <Button aria-label="Save box name" variant="primary" size="sm" onClick={handleSaveBoxName} className={iconButton}>
                <Check size={16} />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              className="flex flex-col items-start min-h-11 px-2 rounded-control hover:bg-[var(--bg-raised)] cursor-pointer min-w-0"
              aria-label={`Rename ${currentBox.boxName}`}
              onClick={() => { setEditNameValue(currentBox.boxName); setIsEditingName(true); }}
            >
              <Typography component="span" className="flex items-center gap-1.5 text-section text-[var(--text-core)] truncate">
                {currentBox.boxName}
                <Edit2 size={14} className="text-[var(--text-subtle)] shrink-0" />
              </Typography>
              <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">Box {currentBoxIndex + 1} of {boxes.length}</Typography>
            </button>
          )}
          <Button variant="ghost" size="sm" className={iconButton} aria-label="Next box" disabled={currentBoxIndex === boxes.length - 1}
            onClick={() => setCurrentBoxIndex(Math.min(boxes.length - 1, currentBoxIndex + 1))}>
            <ChevronRight size={20} />
          </Button>
          <Button variant="ghost" size="sm" className={iconButton} onClick={handleAddBox} title="Add a box" aria-label="Add new box">
            <Plus size={18} />
          </Button>
          {boxes.length > 1 && currentBox.pokemon.every(id => id === null) && (
            <Button variant="danger" size="sm" className={iconButton} onClick={handleDeleteBox} title="Delete this empty box" aria-label="Delete current empty box">
              <Trash2 size={16} />
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="action" size="sm" onClick={() => setShowSortWizard(true)}>
            <ArrowUpDown size={14} /> Sort
          </Button>
          <Button variant="action" size="sm" onClick={handleOpenWallpaperDesigner}>
            <Paintbrush size={14} /> Wallpaper
          </Button>
          <Button variant="action" size="sm" onClick={group.toggleActive} aria-pressed={group.active}
            className={group.active ? '!border-[var(--color-primary)]' : ''}>
            <Copy size={14} /> {group.active ? 'Cancel select' : 'Select'}
          </Button>
        </div>
      </div>

      {/* 2. Tool bars (one at a time) */}
      {paintbrushActive ? (
        <PCBoxPaintbrushToolbar
          paintbrushActive={paintbrushActive}
          paintColor={paintColor}
          setPaintColor={setPaintColor}
          paintTexture={paintTexture}
          setPaintTexture={setPaintTexture}
          paintStyle={paintStyle}
          setPaintStyle={setPaintStyle}
          paintBadge={paintBadge}
          setPaintBadge={setPaintBadge}
          setPaintbrushActive={setPaintbrushActive}
          setShowWallpaperDesigner={setShowWallpaperDesigner}
          showResetDropdown={showResetDropdown}
          setShowResetDropdown={setShowResetDropdown}
          handleResetBoxWallpaper={handleResetBoxWallpaper}
          handleClearPaintedSlots={handleClearPaintedSlots}
          handleResetEntireBox={handleResetEntireBox}
          handleCancelCustomization={handleCancelCustomization}
          handleApplyWallpaperDesign={handleApplyWallpaperDesign}
        />
      ) : showWallpaperDesigner ? (
        <PCBoxWallpaperDesigner
          design={tempBoxDesign}
          onChange={setTempBoxDesign}
          onPaintSlots={() => {
            setShowWallpaperDesigner(false);
            setPaintbrushActive(true);
          }}
          onResetTheme={handleResetBoxWallpaper}
          onClearSlots={handleClearPaintedSlots}
          onResetEverything={handleResetEntireBox}
          onCancel={handleCancelCustomization}
          onApply={handleApplyWallpaperDesign}
        />
      ) : showSortWizard ? (
        <PCBoxSortWizard
          boxes={boxes}
          currentBoxId={currentBox.boxID}
          onCancel={() => setShowSortWizard(false)}
          onSort={handleExecuteSortWizard}
        />
      ) : null}

      {/* 3. The box: the wallpaper is a flat tint with an optional texture */}
      <div
        data-testid="pc-box-grid"
        className={`relative rounded-card border p-card-sm transition-colors duration-300 ${activeColor.bgClass} ${boxStyleClass}`}
      >
        {previewTextureId !== 'none' && (
          <div className="absolute inset-0 rounded-card pointer-events-none opacity-60" style={textureStyle(previewTextureId, previewColorId)} />
        )}
        {previewStyleId === 'cyber' && <Brackets size="w-4 h-4" />}

        <div className="relative grid grid-cols-5 sm:grid-cols-6 gap-2">
          {slots.map((pokemonId, index) => {
            const p = pokemonId ? allPokemon.find(x => x.id === pokemonId) : null;
            const isHeld = !!p && heldPokemon?.pokemonId === pokemonId &&
              heldPokemon?.origin?.type === 'BOX' &&
              heldPokemon?.origin?.boxId === currentBox.boxID;
            const paint = isCustomizing ? tempBoxDesign.slots?.[index] : boxWallpaperDesign.slots?.[index];
            return (
              <BoxSlot
                key={`box-slot-${index}`}
                pokemon={p}
                target={!!heldPokemon && !p}
                held={isHeld}
                selected={!!pokemonId && group.selected.some(item => item.pokemonId === pokemonId)}
                paint={paint as SlotPaint | undefined}
                painting={paintbrushActive}
                shuffling={isShuffling}
                groupActive={group.active}
                groupHasSelection={group.selected.length > 0}
                draggable={canDrag && !!p}
                onActivate={() => handleSlotClick('BOX', index)}
                {...slotDrag('BOX', index)}
              />
            );
          })}
        </div>
      </div>

      {/* 4. Group actions */}
      {group.active && group.selected.length > 0 && (
        <PCBoxGroupBar
          count={group.selected.length}
          boxes={boxes}
          currentBoxIndex={currentBoxIndex}
          onMoveToBox={group.moveToBox}
          onRelease={group.release}
          onClear={group.clear}
        />
      )}

      {/* 5. The party, as the same cells */}
      <section>
        <SectionHeader
          as="h3"
          title="Party"
          count={`${(trainer.active_party || []).filter(Boolean).length} of 6`}
          actions={<Typography component="span" className="text-meta text-[var(--text-subtle)] max-sm:hidden">{heldPokemon ? 'Tap a slot to place it' : 'Drag between box and party'}</Typography>}
          className="mb-2"
        />
        <div className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }).map((_, index) => {
            const pokemonId = trainer.active_party?.[index];
            const p = pokemonId ? allPokemon.find(x => x.id === pokemonId) : null;
            return (
              <BoxSlot
                key={`party-slot-${index}`}
                pokemon={p}
                target={!!heldPokemon && !p}
                held={!!p && heldPokemon?.pokemonId === pokemonId && heldPokemon?.origin?.type === 'ROSTER'}
                selected={false}
                painting={false}
                shuffling={false}
                groupActive={false}
                groupHasSelection={false}
                draggable={canDrag && !!p}
                onActivate={() => handleSlotClick('ROSTER', index)}
                {...slotDrag('ROSTER', index)}
              />
            );
          })}
        </div>
      </section>

    </div>
  );
};
