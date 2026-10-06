import React, { useState, useEffect } from 'react';
import { useDragStore } from '../../store/zustand/useDragStore';
import { Sprite } from '../atoms/PokemonSprite';
import type { PokemonInstance, Trainer, WallpaperDesign, PCBox } from '../../schema';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { showAlert, showConfirm } from '../../store/zustand/useDialogStore';
import { usePokemonSlotMove } from '../../hooks/usePokemonSlotMove';
import {
  ChevronLeft, ChevronRight, Plus, Edit2, Check,
  ArrowUpDown, Copy, Trash2, Paintbrush, ArrowDown
} from 'lucide-react';
import { PCBoxPaintbrushToolbar } from '../molecules/PCBoxPaintbrushToolbar';
import { PCBoxWallpaperDesigner } from './pcbox/PCBoxWallpaperDesigner';
import { PCBoxSortWizard } from './pcbox/PCBoxSortWizard';
import { PCBoxGroupBar } from './pcbox/PCBoxGroupBar';
import { BASE_COLORS } from './pcbox/wallpaperOptions';
import { usePCBoxGroup } from '../../hooks/usePCBoxGroup';
import { sortBoxes, type BoxSortKey } from '../../utils/pcBoxSort';

interface PCBoxGridProps {
  trainer: Trainer;
  allPokemon: PokemonInstance[];
  onTrainerUpdate: (updates: Partial<Trainer>) => Promise<void>;
}


export const PCBoxGrid: React.FC<PCBoxGridProps> = ({ trainer, allPokemon, onTrainerUpdate }) => {
  const heldPokemon = useDragStore((state) => state.heldPokemon);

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

  const handleResetBoxWallpaper = async () => {
    const nextDesign = {
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: tempBoxDesign.slots || {}
    };
    setTempBoxDesign(nextDesign);
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = nextDesign;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
  };

  const handleResetEntireBox = async () => {
    const nextDesign = {
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: {}
    };
    setTempBoxDesign(nextDesign);
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = nextDesign;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
  };

  const handleApplyWallpaperDesign = async () => {
    setBoxWallpaperDesign(tempBoxDesign);
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = tempBoxDesign;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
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

    setTempBoxDesign(nextDesign);
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = nextDesign;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
  };

  const handleClearPaintedSlots = async () => {
    const nextDesign = {
      ...tempBoxDesign,
      slots: {}
    };
    setTempBoxDesign(nextDesign);
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes.find(b => b.boxID === currentBox.boxID);
    if (targetBox) {
      targetBox.wallpaper = nextDesign;
      await onTrainerUpdate({ pc_boxes: newBoxes });
    }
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

  // --- WALLPAPER AND CSS RESOLVERS ---
  const isCustomizing = showWallpaperDesigner || paintbrushActive;
  const previewColorId = isCustomizing ? tempBoxDesign.color : boxWallpaperDesign.color;
  const previewTextureId = isCustomizing ? tempBoxDesign.texture : boxWallpaperDesign.texture;
  const previewStyleId = isCustomizing ? tempBoxDesign.style : boxWallpaperDesign.style;

  const activeColor = BASE_COLORS.find(c => c.id === previewColorId) || BASE_COLORS[0];

  const getStyleEffectClass = (styleId: string, colorId: string) => {
    if (styleId === 'solid') return 'border-2 shadow-inner';
    if (styleId === 'glow') {
      if (colorId === 'red') return 'border-2 shadow-[var(--shadow-card)] border-[var(--color-danger)]/50';
      if (colorId === 'green') return 'border-2 shadow-[var(--shadow-card)] border-[var(--color-success)]/50';
      if (colorId === 'blue') return 'border-2 shadow-[var(--shadow-card)] border-cyan-500/50';
      if (colorId === 'purple') return 'border-2 shadow-[var(--shadow-card)] border-indigo-500/50';
      if (colorId === 'pink') return 'border-2 shadow-[var(--shadow-card)] border-fuchsia-500/50';
      if (colorId === 'orange') return 'border-2 shadow-[var(--shadow-card)] border-orange-500/50';
      return 'border-2 shadow-[var(--shadow-card)]';
    }
    if (styleId === 'cyber') {
      if (colorId === 'red') return 'border-2 border-[var(--color-danger)]/60 ring-2 ring-[var(--color-danger)]/10 shadow-[var(--shadow-card)]';
      if (colorId === 'green') return 'border-2 border-[var(--color-success)]/60 ring-2 ring-[var(--color-success)]/10 shadow-[var(--shadow-card)]';
      if (colorId === 'blue') return 'border-2 border-cyan-500/60 ring-2 ring-cyan-500/10 shadow-[var(--shadow-card)]';
      if (colorId === 'purple') return 'border-2 border-indigo-500/60 ring-2 ring-indigo-500/10 shadow-[var(--shadow-card)]';
      if (colorId === 'pink') return 'border-2 border-fuchsia-500/60 ring-2 ring-fuchsia-500/15 shadow-[var(--shadow-card)]';
      if (colorId === 'orange') return 'border-2 border-orange-500/60 ring-2 ring-orange-500/10 shadow-[var(--shadow-card)]';
      return 'border-2 border-[var(--border-subtle)] ring-1 ring-white/10';
    }
    return '';
  };

  const getTextureStyle = (textureId: string, colorId: string) => {
    let colorOpacity = 'rgba(255, 255, 255, 0.05)';
    if (colorId === 'pink') colorOpacity = 'rgba(217, 70, 239, 0.08)';
    if (colorId === 'blue') colorOpacity = 'rgba(6, 182, 212, 0.08)';
    if (colorId === 'red') colorOpacity = 'rgba(239, 68, 68, 0.08)';

    if (textureId === 'dots') {
      return {
        backgroundImage: `radial-gradient(${colorOpacity} 1px, transparent 0)`,
        backgroundSize: '16px 16px'
      };
    }
    if (textureId === 'stripes') {
      return {
        backgroundImage: `linear-gradient(45deg, ${colorOpacity} 25%, transparent 25%, transparent 50%, ${colorOpacity} 50%, ${colorOpacity} 75%, transparent 75%, transparent)`,
        backgroundSize: '20px 20px'
      };
    }
    if (textureId === 'grid') {
      return {
        backgroundImage: `linear-gradient(${colorOpacity} 1px, transparent 1px), linear-gradient(90deg, ${colorOpacity} 1px, transparent 1px)`,
        backgroundSize: '20px 20px'
      };
    }
    return {};
  };

  return (
    <div className="flex flex-col h-full gap-4">

      {/* 1. Box Navigation Header */}
      <Card variant="surface" padding="md" className="flex justify-between items-center shrink-0 shadow-lg relative z-10" elevation={1}>
        <Button
          variant="ghost"
          onClick={() => setCurrentBoxIndex(Math.max(0, currentBoxIndex - 1))}
          disabled={currentBoxIndex === 0}
          className="min-w-0 p-2 h-10 w-10 flex items-center justify-center border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-raised)]"
        >
          <ChevronLeft size={20} />
        </Button>

        <div className="flex flex-col items-center flex-1">
          {isEditingName ? (
            <div className="flex items-center gap-2">
              <Input
                value={editNameValue}
                onChange={e => setEditNameValue(e.target.value)}
                className="py-1 px-3 text-center text-sm font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 transition-all font-mono"
                autoFocus
                onKeyDown={e => e.key === 'Enter' && handleSaveBoxName()}
              />
              <Button variant="success" size="sm" onClick={handleSaveBoxName} className="p-2 min-w-0 h-9 w-9 flex items-center justify-center">
                <Check size={16} />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2 group cursor-pointer hover:opacity-80 transition-opacity" onClick={() => {
              setEditNameValue(currentBox.boxName);
              setIsEditingName(true);
            }}>
              <Typography variant="h3" className="font-bold tracking-wide capitalize">{currentBox.boxName}</Typography>
              <Edit2 size={13} className="opacity-0 group-hover:opacity-60 transition-opacity text-[var(--text-subtle)]" />
            </div>
          )}
          <Typography variant="caption" color="subtle" className="mt-1 tracking-widest uppercase text-[10px] font-bold">
            Box {currentBoxIndex + 1} of {boxes.length}
          </Typography>
        </div>

        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() => setCurrentBoxIndex(Math.min(boxes.length - 1, currentBoxIndex + 1))}
            disabled={currentBoxIndex === boxes.length - 1}
            className="min-w-0 p-2 h-10 w-10 flex items-center justify-center border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-raised)]"
          >
            <ChevronRight size={20} />
          </Button>
          <Button variant="action" onClick={handleAddBox} title="Add New Box" className="min-w-0 p-2 h-10 w-10 flex items-center justify-center border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-raised)]">
            <Plus size={20} />
          </Button>
          {boxes.length > 1 && currentBox.pokemon.every(id => id === null) && (
            <Button
              variant="ghost"
              onClick={handleDeleteBox}
              title="Delete Current Empty Box"
              className="min-w-0 p-2 h-10 w-10 flex items-center justify-center border border-[var(--color-danger)]/30 text-[var(--color-danger)] rounded-lg hover:bg-[var(--color-danger)]/30 hover:border-[var(--color-danger)]/60 transition-colors"
            >
              <Trash2 size={20} />
            </Button>
          )}
        </div>
      </Card>

      {/* 2. Management Controls Bar (Sorting, Wallpapers, Multi-Select) or Slim Toolbars */}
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
      ) : (
        <Card variant="surface" padding="sm" className="flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 shadow-sm border border-[var(--border-subtle)]" elevation={1}>
          {/* Sort and Wallpaper Designer launchers */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sorting Wizard Trigger */}
            <Button
              variant="action"
              size="sm"
              onClick={() => setShowSortWizard(true)}
              className="h-8 px-3 text-xs flex items-center gap-1.5 border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-raised)] bg-[var(--bg-surface)] font-bold text-[var(--text-core)] cursor-pointer"
            >
              <ArrowUpDown size={12} className="text-[var(--color-primary)]" />
              Sort Wizard
            </Button>

            {/* Wallpaper Designer Trigger */}
            <Button
              variant="action"
              size="sm"
              onClick={handleOpenWallpaperDesigner}
              className="h-8 px-3 text-xs flex items-center gap-1.5 border border-[var(--border-subtle)] rounded-lg hover:bg-[var(--bg-raised)] bg-[var(--bg-surface)] font-bold text-[var(--text-core)] cursor-pointer"
            >
              <Paintbrush size={12} className="text-[var(--color-primary)]" />
              Wallpaper Designer
            </Button>
          </div>

          {/* Multi-Select Toggle */}
          <Button
            variant="outline"
            size="sm"
            onClick={group.toggleActive}
            className={`h-8 px-3 text-xs uppercase font-black tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${group.active ? '!bg-[var(--color-primary)]/20 !border-[var(--color-primary)] !text-[var(--color-primary)] shadow-[var(--shadow-card)]' : 'opacity-70 hover:opacity-100'}`}
          >
            <Copy size={12} /> {group.active ? 'Cancel Multi' : 'Select Group'}
          </Button>
        </Card>
      )}

      {/* 3. Main Grid Panel (Custom Wallpaper Styles) */}
      <Card variant="panel"
        padding="md"
        className={`flex-1 overflow-y-auto transition-all duration-300 relative border-2 ${activeColor.bgClass} ${getStyleEffectClass(previewStyleId, previewColorId)}`} elevation={1}>
        {/* Dynamic Texture Overlay Grid */}
        {previewTextureId !== 'none' && (
          <div
            className="absolute inset-0 pointer-events-none opacity-40 transition-all duration-300 z-0"
            style={getTextureStyle(previewTextureId, previewColorId)}
          ></div>
        )}

        {/* Corner Neon Indicators for Cyber Style */}
        {previewStyleId === 'cyber' && (
          <div className="absolute inset-0 pointer-events-none z-10">
            <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-inherit"></div>
            <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-inherit"></div>
            <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-inherit"></div>
            <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-inherit"></div>
          </div>
        )}

        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2 relative z-10">
          {slots.map((pokemonId, index) => {
            const p = pokemonId ? allPokemon.find(x => x.id === pokemonId) : null;
            const isTarget = heldPokemon && !p;

            const isHeld = heldPokemon?.pokemonId === pokemonId &&
              p !== null &&
              heldPokemon?.origin?.type === 'BOX' &&
              heldPokemon?.origin?.boxId === currentBox.boxID;

            const isSelected = group.selected.some(item => item.pokemonId === pokemonId);

            const slotOverride = isCustomizing ? tempBoxDesign.slots?.[index] : boxWallpaperDesign.slots?.[index];

            // Resolve background class for custom painted slot
            const getSlotBgClass = () => {
              if (slotOverride) {
                const colorId = slotOverride.color;
                if (colorId === 'default') return 'bg-[var(--bg-surface)]/25 border-[var(--border-subtle)]/60 backdrop-blur-sm shadow-inner';
                if (colorId === 'red') return 'bg-gradient-to-br from-red-950/50 to-red-900/30 border-[var(--color-danger)]/40 backdrop-blur-sm text-[var(--color-danger)]';
                if (colorId === 'green') return 'bg-gradient-to-br from-emerald-950/50 to-green-950/30 border-[var(--color-success)]/40 backdrop-blur-sm text-[var(--color-success)]';
                if (colorId === 'blue') return 'bg-gradient-to-br from-cyan-950/50 to-blue-950/30 border-cyan-500/40 backdrop-blur-sm text-cyan-100';
                if (colorId === 'purple') return 'bg-gradient-to-br from-indigo-950/50 to-violet-950/30 border-indigo-500/40 backdrop-blur-sm text-indigo-100';
                if (colorId === 'pink') return 'bg-gradient-to-br from-purple-950/50 to-fuchsia-950/30 border-fuchsia-500/40 backdrop-blur-sm text-fuchsia-100';
                if (colorId === 'orange') return 'bg-gradient-to-br from-amber-950/50 to-orange-950/30 border-orange-500/40 backdrop-blur-sm text-orange-100';
              }
              return p
                ? 'bg-[var(--bg-surface)]/25 border-[var(--border-subtle)]/60 backdrop-blur-sm shadow-inner hover:border-[var(--color-primary)] hover:scale-105'
                : 'bg-black/15 border-dashed border-[var(--border-subtle)]/40 hover:bg-black/25 hover:border-[var(--color-primary)]/40';
            };

            const slotBgClass = getSlotBgClass();
            const slotBorderClass = slotOverride ? getStyleEffectClass(slotOverride.style, slotOverride.color) : '';
            const paintbrushHoverClass = paintbrushActive ? 'hover:ring-2 hover:ring-purple-400 hover:border-purple-400 cursor-crosshair' : '';

            return (
              <div
                key={`box-slot-${index}`}
                onClick={() => handleSlotClick('BOX', index)}
                className={`
                  w-full aspect-square rounded-xl border-2 cursor-pointer transition-all duration-200 relative group overflow-hidden ${slotBgClass} ${slotBorderClass} ${paintbrushHoverClass}
                  ${isShuffling ? 'scale-[0.85] opacity-25 -rotate-2 duration-300' : 'scale-100 opacity-100'}
                  ${isTarget ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10 animate-pulse' : ''}
                  ${isHeld ? 'opacity-30 ring-2 ring-yellow-400 border-yellow-400 scale-95' : ''}
                  ${isSelected ? '!border-[var(--color-primary)] !ring-2 !ring-[var(--color-primary)] scale-[0.97] shadow-[var(--shadow-card)] !bg-gradient-to-br !from-blue-950/20 !to-indigo-950/20' : ''}
                `}
              >
                {/* Slot custom texture pattern */}
                {slotOverride && slotOverride.texture !== 'none' && (
                  <div
                    className="absolute inset-0 pointer-events-none opacity-40 z-0 rounded-xl"
                    style={getTextureStyle(slotOverride.texture, slotOverride.color)}
                  ></div>
                )}

                {/* Corner indicators for cyber style inside custom slots */}
                {slotOverride?.style === 'cyber' && (
                  <div className="absolute inset-0 pointer-events-none z-10 border-inherit rounded-xl">
                    <div className="absolute top-1 left-1 w-2 h-2 border-t border-l border-inherit"></div>
                    <div className="absolute top-1 right-1 w-2 h-2 border-t border-r border-inherit"></div>
                    <div className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-inherit"></div>
                    <div className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-inherit"></div>
                  </div>
                )}

                {/* Custom Slot Corner Badge */}
                {slotOverride?.badge && slotOverride.badge !== 'none' && (
                  <div
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-xs shadow-md border border-white/20 z-20"
                    title={`Slot Tag: ${slotOverride.badge}`}
                  >
                    {slotOverride.badge === 'star' && '⭐'}
                    {slotOverride.badge === 'heart' && '❤️'}
                    {slotOverride.badge === 'skull' && '💀'}
                    {slotOverride.badge === 'trophy' && '🏆'}
                  </div>
                )}

                <div className="absolute inset-0 flex items-center justify-center p-1 z-10">
                  {p && (
                    <Sprite
                      url={p.sprite_url}
                      name={p.name}
                      isShiny={p.is_shiny}
                      gender={p.gender as any}
                      isFainted={p.current_hp === 0}
                      sprites={p.sprites}
                      size="lg"
                      className="w-full h-full flex items-center justify-center rendering-pixelated"
                    />
                  )}
                  {p?.held_item_id && (
                    <div className="absolute bottom-1 right-1 w-2.5 h-2.5 bg-[var(--color-primary)] rounded-full border border-[var(--bg-surface)] shadow-md animate-pulse" title="Holding Item" />
                  )}
                </div>

                {/* Selection Checkbox Overlay */}
                {group.active && p && (
                  <div className={`absolute top-1 left-1 w-4 h-4 rounded border flex items-center justify-center transition-all z-20 ${isSelected ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white shadow-md scale-105' : 'bg-black/40 border-white/20'}`}>
                    {isSelected && <Check size={10} className="stroke-[4px]" />}
                  </div>
                )}

                {/* Active Group Placement Indicator on Empty Slots */}
                {group.active && !p && group.selected.length > 0 && (
                  <div className="absolute inset-0 bg-[var(--color-primary)]/10 border-2 border-dashed border-[var(--color-primary)]/40 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all shadow-[var(--shadow-card)] z-20">
                    <ArrowDown size={14} className="text-[var(--color-primary)] animate-bounce" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* 4. Sliding Group Operations Action Bar */}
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

      {/* 5. Active Party Row */}
      <Card variant="surface" padding="sm" className="shrink-0 mt-2 border-t-4 border-t-[var(--color-primary)] shadow-md" elevation={1}>
        <Typography variant="label" className="mb-2 block text-center uppercase tracking-widest text-[10px] font-bold text-[var(--text-subtle)]">Active Roster</Typography>
        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
          {Array.from({ length: 6 }).map((_, index) => {
            const pokemonId = trainer.active_party?.[index];
            const p = pokemonId ? allPokemon.find(x => x.id === pokemonId) : null;
            const isTarget = heldPokemon && !p;
            const isHeld = heldPokemon?.pokemonId === pokemonId && p !== null && heldPokemon.origin.type === 'ROSTER';

            return (
              <div
                key={`party-slot-${index}`}
                onClick={() => handleSlotClick('ROSTER', index)}
                className={`
                        w-full aspect-square rounded-xl border-2 cursor-pointer transition-all duration-200 relative hover:scale-105
                        ${p ? 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:border-[var(--color-primary)] shadow-lg' : 'bg-black/10 border-dashed border-[var(--border-subtle)] hover:border-[var(--color-primary)]'}
                        ${isTarget ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/20 animate-pulse' : ''}
                        ${isHeld ? 'opacity-30 ring-2 ring-yellow-400 border-yellow-400 scale-95' : ''}
                      `}
              >
                <div className="absolute inset-0 flex items-center justify-center p-1">
                  {p && (
                    <Sprite
                      url={p.sprite_url}
                      name={p.name}
                      isShiny={p.is_shiny}
                      gender={p.gender as any}
                      isFainted={p.current_hp === 0}
                      sprites={p.sprites}
                      size="lg"
                      className="w-full h-full flex items-center justify-center rendering-pixelated"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

    </div>
  );
};
