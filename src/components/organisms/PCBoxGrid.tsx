import React, { useState, useEffect } from 'react';
import { useDragStore } from '../../stores/useDragStore';
import { Sprite } from '../atoms/PokemonSprite';
import type { PokemonInstance, Trainer } from '../../schema';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { AlertModal } from '../atoms/AlertModal';
import { ConfirmModal } from '../atoms/ConfirmModal';
import { 
  ChevronLeft, ChevronRight, Plus, Edit2, Check, 
  ArrowUpDown, Copy, Trash2, FolderSync, X, Paintbrush, ArrowDown
} from 'lucide-react';

interface PCBoxGridProps {
  trainer: Trainer;
  allPokemon: PokemonInstance[];
  onTrainerUpdate: (updates: Partial<Trainer>) => Promise<void>;
}

interface SlotDesign {
  color: string;
  texture: string;
  style: string;
  badge?: string;
}

interface WallpaperDesign {
  color: string;
  texture: string;
  style: string;
  slots?: Record<number, SlotDesign>;
}

const BASE_COLORS = [
  { id: 'default', label: 'Default Theme', bgClass: 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-core)]' },
  { id: 'red', label: 'Magma Red', bgClass: 'bg-gradient-to-br from-red-950/80 to-red-900/60 border-red-700/40 text-red-100' },
  { id: 'green', label: 'Forest Green', bgClass: 'bg-gradient-to-br from-emerald-950/80 to-green-950/60 border-emerald-700/40 text-green-100' },
  { id: 'blue', label: 'Ocean Blue', bgClass: 'bg-gradient-to-br from-cyan-950/80 to-blue-950/60 border-cyan-700/40 text-cyan-100' },
  { id: 'purple', label: 'Misty Purple', bgClass: 'bg-gradient-to-br from-indigo-950/80 to-violet-950/60 border-indigo-700/40 text-indigo-100' },
  { id: 'pink', label: 'Cyber Pink', bgClass: 'bg-gradient-to-br from-purple-950/90 to-fuchsia-950/80 border-fuchsia-600/40 text-fuchsia-100' },
  { id: 'orange', label: 'Amber Orange', bgClass: 'bg-gradient-to-br from-amber-950/80 to-orange-950/60 border-orange-700/40 text-orange-100' }
];

const TEXTURE_PATTERNS = [
  { id: 'none', label: 'Plain Gradient' },
  { id: 'dots', label: 'Retro Dots' },
  { id: 'stripes', label: 'Retro Scanlines' },
  { id: 'grid', label: 'Synthwave Grid' }
];

const STYLE_EFFECTS = [
  { id: 'solid', label: 'Clean Border' },
  { id: 'glow', label: 'Outer Glow' },
  { id: 'cyber', label: 'Glowing Cyber Brackets' }
];

export const PCBoxGrid: React.FC<PCBoxGridProps> = ({ trainer, allPokemon, onTrainerUpdate }) => {
  const heldPokemon = useDragStore((state) => state.heldPokemon);
  const setHeldPokemon = useDragStore((state) => state.setHeldPokemon);
  
  const [currentBoxIndex, setCurrentBoxIndex] = useState(0);
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState('');
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);
  
  // Custom states for the new upgrades
  const [boxWallpaperDesign, setBoxWallpaperDesign] = useState<WallpaperDesign>({
    color: 'default',
    texture: 'none',
    style: 'solid'
  });
  
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Array<{ pokemonId: string; originBoxId: string; originIndex: number }>>([]);
  const [showReleaseConfirm, setShowReleaseConfirm] = useState(false);
  
  // Modals visibility
  const [showSortWizard, setShowSortWizard] = useState(false);
  const [showWallpaperDesigner, setShowWallpaperDesigner] = useState(false);
  const [showResetDropdown, setShowResetDropdown] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // Sorting selections
  const [sortBoxesSelection, setSortBoxesSelection] = useState<Record<string, boolean>>({});
  const [sortKeySelection, setSortKeySelection] = useState<'name' | 'level' | 'bst' | 'type'>('name');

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
  const boxes = trainer.pc_boxes?.length > 0 ? trainer.pc_boxes : [{ boxID: 'default', boxName: 'Box 1', pokemon: Array(30).fill(null) }];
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

  // Synchronize wallpaper selection when changing active boxes
  useEffect(() => {
    if (trainer?.id && currentBox?.boxID) {
      const savedDesignStr = localStorage.getItem(`pc-box-design-v2-${trainer.id}-${currentBox.boxID}`);
      if (savedDesignStr) {
        try {
          const design = JSON.parse(savedDesignStr);
          setBoxWallpaperDesign(design);
        } catch (e) {
          console.error("Failed to parse box design", e);
        }
      } else {
        setBoxWallpaperDesign({ color: 'default', texture: 'none', style: 'solid', slots: {} });
      }
    }
  }, [currentBoxIndex, currentBox?.boxID, trainer?.id]);

  const handleResetBoxWallpaper = () => {
    setTempBoxDesign({
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: tempBoxDesign.slots || {}
    });
  };

  const handleResetEntireBox = () => {
    setTempBoxDesign({
      color: 'default',
      texture: 'none',
      style: 'solid',
      slots: {}
    });
  };

  const handleApplyWallpaperDesign = () => {
    setBoxWallpaperDesign(tempBoxDesign);
    if (trainer?.id && currentBox?.boxID) {
      localStorage.setItem(`pc-box-design-v2-${trainer.id}-${currentBox.boxID}`, JSON.stringify(tempBoxDesign));
    }
    setPaintbrushActive(false);
    setShowWallpaperDesigner(false);
  };

  const handlePaintSlot = (index: number) => {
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
  };

  const handleClearPaintedSlots = () => {
    setTempBoxDesign({
      ...tempBoxDesign,
      slots: {}
    });
  };

  const handleOpenWallpaperDesigner = () => {
    setTempBoxDesign(structuredClone(boxWallpaperDesign));
    setShowWallpaperDesigner(true);
  };

  const handleCancelCustomization = () => {
    const hasUnsavedChanges = JSON.stringify(tempBoxDesign) !== JSON.stringify(boxWallpaperDesign);
    if (hasUnsavedChanges) {
      setShowCancelConfirm(true);
    } else {
      setPaintbrushActive(false);
      setShowWallpaperDesigner(false);
    }
  };

  const handleConfirmCancelCustomization = () => {
    setPaintbrushActive(false);
    setShowWallpaperDesigner(false);
    setShowCancelConfirm(false);
  };

  const handleOpenSortWizard = () => {
    const initialSelection: Record<string, boolean> = {};
    boxes.forEach(b => {
      initialSelection[b.boxID] = b.boxID === currentBox.boxID;
    });
    setSortBoxesSelection(initialSelection);
    setShowSortWizard(true);
  };

  const handleSelectAllBoxes = () => {
    const allSelected = boxes.every(b => sortBoxesSelection[b.boxID]);
    const nextSelection: Record<string, boolean> = {};
    boxes.forEach(b => {
      nextSelection[b.boxID] = !allSelected;
    });
    setSortBoxesSelection(nextSelection);
  };

  const handleExecuteSortWizard = async () => {
    const selectedBoxIds = Object.keys(sortBoxesSelection).filter(id => sortBoxesSelection[id]);
    if (selectedBoxIds.length === 0) {
      setAlertModal({
        isOpen: true,
        title: "No Boxes Selected",
        message: "Please select at least one box to sort."
      });
      return;
    }

    const newBoxes = structuredClone(boxes);

    selectedBoxIds.forEach(boxId => {
      const box = newBoxes.find(b => b.boxID === boxId);
      if (box) {
        const pokemonIds = box.pokemon.filter((id): id is string => id !== null);
        
        const pokemonData = pokemonIds.map(id => {
          const p = allPokemon.find(x => x.id === id);
          return { id, p };
        }).filter((item): item is { id: string; p: PokemonInstance } => item.p !== undefined);

        pokemonData.sort((a, b) => {
          if (sortKeySelection === 'name') {
            return a.p.name.localeCompare(b.p.name);
          } else if (sortKeySelection === 'level') {
            return b.p.level - a.p.level;
          } else if (sortKeySelection === 'bst') {
            const getBST = (pkm: PokemonInstance) => 
              Object.values(pkm.base_stats).reduce((sum, v) => sum + v, 0);
            return getBST(b.p) - getBST(a.p);
          } else if (sortKeySelection === 'type') {
            const typeA = a.p.types[0] || '';
            const typeB = b.p.types[0] || '';
            return typeA.localeCompare(typeB);
          }
          return 0;
        });

        const sortedSlots = Array(30).fill(null);
        pokemonData.forEach((item, idx) => {
          sortedSlots[idx] = item.id;
        });
        box.pokemon = sortedSlots;
      }
    });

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

    // If multi-select is active and clicking inside the active box
    if (multiSelectMode && destinationType === 'BOX') {
      const pId = slots[index];
      
      if (pId) {
        // Toggle selection
        const isAlreadySelected = selectedItems.some(item => item.pokemonId === pId);
        if (isAlreadySelected) {
          setSelectedItems(selectedItems.filter(item => item.pokemonId !== pId));
        } else {
          setSelectedItems([...selectedItems, { pokemonId: pId, originBoxId: currentBox.boxID, originIndex: index }]);
        }
      } else {
        // Clicked an EMPTY slot: Execute Fill-and-Drop!
        if (selectedItems.length === 0) return;
        await handleGroupFillAndDrop(index);
      }
      return;
    }

    let destPokemonId: string | null = null;
    let boxId = currentBox.boxID;

    if (destinationType === 'BOX') {
        destPokemonId = slots[index];
    } else {
        destPokemonId = trainer.active_party[index] || null;
        boxId = undefined as any; // Roster doesn't use boxId
    }

    const destination = { type: destinationType, index, boxId };

    if (!heldPokemon) {
      if (destPokemonId) {
        const pData = allPokemon.find(p => p.id === destPokemonId);
        if (pData) {
          setHeldPokemon({
            pokemonId: destPokemonId,
            origin: destination,
            spriteUrl: pData.sprite_url,
            isShiny: pData.is_shiny,
            gender: pData.gender
          });
        }
      }
      return;
    }

    if (
      heldPokemon.origin.type === destination.type &&
      heldPokemon.origin.index === destination.index &&
      heldPokemon.origin.boxId === destination.boxId
    ) {
      setHeldPokemon(null);
      return;
    }

    const newBoxes = structuredClone(boxes);
    const originBox = newBoxes.find(b => b.boxID === heldPokemon.origin.boxId);
    const destBox = newBoxes.find(b => b.boxID === destination.boxId);
    
    const activeParty = [...(trainer.active_party || [])];
    while(activeParty.length < 6) activeParty.push(null as any); // Pad array

    if (heldPokemon.origin.type === 'ROSTER') {
      activeParty[heldPokemon.origin.index] = destPokemonId as any; 
    } else if (originBox) {
      originBox.pokemon[heldPokemon.origin.index] = destPokemonId;
    }

    if (destination.type === 'ROSTER') {
      activeParty[destination.index] = heldPokemon.pokemonId;
    } else if (destBox) {
      destBox.pokemon[destination.index] = heldPokemon.pokemonId;
    }

    const cleanParty = activeParty.filter(id => id !== null);

    if (cleanParty.length > 6) {
      setAlertModal({ isOpen: true, title: "Party Full", message: "Party is full!" });
      setHeldPokemon(null);
      return;
    }

    try {
      await onTrainerUpdate({ active_party: cleanParty, pc_boxes: newBoxes });
      setHeldPokemon(null);
    } catch (err) {
      console.error("Failed to move pokemon", err);
    }
  };

  const handleGroupFillAndDrop = async (startSlotIdx: number) => {
    const newBoxes = structuredClone(boxes);
    const targetBox = newBoxes[currentBoxIndex];
    
    // Gather available empty slots in the current box, starting from the clicked index and wrapping around
    const emptySlots: number[] = [];
    
    // Search forward from clicked index to 29
    for (let i = startSlotIdx; i < 30; i++) {
      if (targetBox.pokemon[i] === null) emptySlots.push(i);
    }
    // Search from 0 to startSlotIdx - 1
    if (emptySlots.length < selectedItems.length) {
      for (let i = 0; i < startSlotIdx; i++) {
        if (targetBox.pokemon[i] === null) emptySlots.push(i);
      }
    }

    if (emptySlots.length < selectedItems.length) {
      setAlertModal({
        isOpen: true,
        title: "Insufficient Space",
        message: `This box only has ${emptySlots.length} empty slot(s), but you are dropping ${selectedItems.length} Pokémon.`
      });
      return;
    }

    // Move selected Pokémon (skipping occupied indices and mapping consecutive indexes)
    selectedItems.forEach((item, idx) => {
      // 1. Remove from origin box
      const originBox = newBoxes.find(b => b.boxID === item.originBoxId);
      if (originBox) {
        originBox.pokemon[item.originIndex] = null;
      }
      // 2. Place in destination empty slot
      const destSlot = emptySlots[idx];
      targetBox.pokemon[destSlot] = item.pokemonId;
    });

    try {
      await onTrainerUpdate({ pc_boxes: newBoxes });
      setSelectedItems([]);
      setMultiSelectMode(false);
    } catch (err) {
      console.error("Failed to execute group fill and drop", err);
    }
  };

  const handleAddBox = async () => {
    const newBoxes = [
        ...boxes,
        { boxID: crypto.randomUUID(), boxName: `Box ${boxes.length + 1}`, pokemon: Array(30).fill(null) }
    ];
    await onTrainerUpdate({ pc_boxes: newBoxes });
    setCurrentBoxIndex(newBoxes.length - 1);
  };

  const handleDeleteCurrentBox = async () => {
    if (boxes.length <= 1) return;
    
    // Safety check: is it empty?
    const isEmpty = currentBox.pokemon.every(id => id === null);
    if (!isEmpty) {
      setAlertModal({
        isOpen: true,
        title: "Box Not Empty",
        message: "You can only delete a box if it is completely empty of Pokémon."
      });
      return;
    }

    const newBoxes = boxes.filter((_, idx) => idx !== currentBoxIndex);
    const nextIndex = Math.max(0, currentBoxIndex - 1);

    if (trainer?.id && currentBox?.boxID) {
      localStorage.removeItem(`pc-box-design-v2-${trainer.id}-${currentBox.boxID}`);
    }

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

  const handleMoveGroupToBox = async (targetBoxIndex: number) => {
    if (targetBoxIndex === currentBoxIndex) return;
    const destinationBox = boxes[targetBoxIndex];
    if (!destinationBox) return;

    const newBoxes = structuredClone(boxes);
    const targetPCBox = newBoxes[targetBoxIndex];

    const freeSlots: number[] = [];
    targetPCBox.pokemon.forEach((id, idx) => {
      if (id === null) freeSlots.push(idx);
    });

    if (freeSlots.length < selectedItems.length) {
      setAlertModal({
        isOpen: true,
        title: "Insufficient Box Space",
        message: `The destination box only has ${freeSlots.length} slot(s) free, but you selected ${selectedItems.length} Pokémon.`
      });
      return;
    }

    selectedItems.forEach((item, idx) => {
      const originBox = newBoxes.find(b => b.boxID === item.originBoxId);
      if (originBox) {
        originBox.pokemon[item.originIndex] = null;
      }
      const destSlot = freeSlots[idx];
      targetPCBox.pokemon[destSlot] = item.pokemonId;
    });

    await onTrainerUpdate({ pc_boxes: newBoxes });
    setSelectedItems([]);
    setMultiSelectMode(false);
  };

  const handleConfirmReleaseGroup = async () => {
    const newBoxes = structuredClone(boxes);
    selectedItems.forEach(item => {
      const originBox = newBoxes.find(b => b.boxID === item.originBoxId);
      if (originBox) {
        originBox.pokemon[item.originIndex] = null;
      }
    });

    await onTrainerUpdate({ pc_boxes: newBoxes });
    setSelectedItems([]);
    setMultiSelectMode(false);
    setShowReleaseConfirm(false);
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
      if (colorId === 'red') return 'border-2 shadow-[0_0_30px_rgba(239,68,68,0.25)] border-red-500/50';
      if (colorId === 'green') return 'border-2 shadow-[0_0_30px_rgba(16,185,129,0.25)] border-emerald-500/50';
      if (colorId === 'blue') return 'border-2 shadow-[0_0_30px_rgba(6,182,212,0.25)] border-cyan-500/50';
      if (colorId === 'purple') return 'border-2 shadow-[0_0_30px_rgba(139,92,246,0.25)] border-indigo-500/50';
      if (colorId === 'pink') return 'border-2 shadow-[0_0_30px_rgba(217,70,239,0.35)] border-fuchsia-500/50';
      if (colorId === 'orange') return 'border-2 shadow-[0_0_30px_rgba(249,115,22,0.25)] border-orange-500/50';
      return 'border-2 shadow-[0_0_20px_rgba(0,0,0,0.5)]';
    }
    if (styleId === 'cyber') {
      if (colorId === 'red') return 'border-2 border-red-500/60 ring-2 ring-red-500/10 shadow-[inset_0_0_30px_rgba(239,68,68,0.1)]';
      if (colorId === 'green') return 'border-2 border-emerald-500/60 ring-2 ring-emerald-500/10 shadow-[inset_0_0_30px_rgba(16,185,129,0.1)]';
      if (colorId === 'blue') return 'border-2 border-cyan-500/60 ring-2 ring-cyan-500/10 shadow-[inset_0_0_30px_rgba(6,182,212,0.1)]';
      if (colorId === 'purple') return 'border-2 border-indigo-500/60 ring-2 ring-indigo-500/10 shadow-[inset_0_0_30px_rgba(139,92,246,0.1)]';
      if (colorId === 'pink') return 'border-2 border-fuchsia-500/60 ring-2 ring-fuchsia-500/15 shadow-[inset_0_0_35px_rgba(217,70,239,0.15)]';
      if (colorId === 'orange') return 'border-2 border-orange-500/60 ring-2 ring-orange-500/10 shadow-[inset_0_0_30px_rgba(249,115,22,0.1)]';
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
      <Card variant="surface" padding="md" className="flex justify-between items-center shrink-0 shadow-lg relative z-10">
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
                        className="py-1 px-3 text-center text-sm font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20 transition-all font-mono"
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
                onClick={handleDeleteCurrentBox} 
                title="Delete Current Empty Box" 
                className="min-w-0 p-2 h-10 w-10 flex items-center justify-center border border-red-500/30 text-red-400 rounded-lg hover:bg-red-950/30 hover:border-red-500/60 transition-colors"
              >
                <Trash2 size={20} />
              </Button>
            )}
        </div>
      </Card>

      {/* 2. Management Controls Bar (Sorting, Wallpapers, Multi-Select) or Slim Toolbars */}
      {paintbrushActive ? (
        <Card 
          variant="panel" 
          padding="sm" 
          className="bg-purple-950/20 border-2 border-purple-500/40 shadow-[0_0_20px_rgba(168,85,247,0.15)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative"
        >
          <div className="flex items-center gap-2">
            <Paintbrush size={16} className="text-purple-400 animate-pulse" />
            <Typography variant="body" className="font-bold text-purple-100 text-sm">Slot Paintbrush Tool</Typography>
            <Typography variant="caption" className="text-purple-300/80 hidden lg:inline-block ml-1 font-medium text-xs">Click slots in the box to paint them!</Typography>
          </div>

          <div className="flex items-center gap-3.5 flex-wrap">
            {/* 1. Brush Color */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Color:</span>
              <select
                value={paintColor}
                onChange={(e) => setPaintColor(e.target.value)}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                <option value="default">Default / Eraser</option>
                <option value="red">Magma Red</option>
                <option value="green">Forest Green</option>
                <option value="blue">Ocean Blue</option>
                <option value="purple">Misty Purple</option>
                <option value="pink">Cyber Pink</option>
                <option value="orange">Amber Orange</option>
              </select>
            </div>

            {/* 2. Brush Texture */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Texture:</span>
              <select
                value={paintTexture}
                onChange={(e) => setPaintTexture(e.target.value)}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                <option value="none">Plain / None</option>
                <option value="dots">Retro Dots</option>
                <option value="stripes">Retro Scanlines</option>
                <option value="grid">Synthwave Grid</option>
              </select>
            </div>

            {/* 3. Brush Border Style */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Style:</span>
              <select
                value={paintStyle}
                onChange={(e) => setPaintStyle(e.target.value)}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                <option value="solid">Clean Border</option>
                <option value="glow">Outer Glow</option>
                <option value="cyber">Glowing Cyber Brackets</option>
              </select>
            </div>

            {/* 4. Slot Badge */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Badge:</span>
              <select
                value={paintBadge}
                onChange={(e) => setPaintBadge(e.target.value)}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                <option value="none">None</option>
                <option value="star">Star ⭐</option>
                <option value="heart">Heart ❤️</option>
                <option value="skull">Skull 💀</option>
                <option value="trophy">Trophy 🏆</option>
              </select>
            </div>

            {/* Transition to Wallpaper Editor */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPaintbrushActive(false);
                setShowWallpaperDesigner(true);
              }}
              className="h-8 px-2.5 bg-purple-950/40 border border-purple-500/35 text-purple-200 text-xs font-bold hover:bg-purple-900/30 flex items-center gap-1 cursor-pointer"
            >
              🖼️ Wallpaper Editor
            </Button>

            {/* Unified Reset Dropdown */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowResetDropdown(!showResetDropdown)}
                className="h-8 px-2.5 bg-purple-950/40 border border-purple-500/30 text-purple-200 text-xs font-bold hover:bg-purple-900/30 flex items-center gap-1 cursor-pointer"
                title="Reset customization options"
              >
                Reset... <span className="text-[10px] opacity-70">▼</span>
              </Button>

              {showResetDropdown && (
                <div className="absolute top-9 right-0 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl p-2 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                  <button 
                    type="button"
                    onClick={() => {
                      handleResetBoxWallpaper();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-orange-200 hover:bg-orange-950/20 hover:text-orange-100 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Reset Theme
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      handleClearPaintedSlots();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-950/20 hover:text-red-200 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Clear Slots
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      handleResetEntireBox();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-red-100 bg-red-950/30 hover:bg-red-950/50 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Reset Everything
                  </button>
                </div>
              )}
            </div>

            {/* Cancel Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCancelCustomization}
              className="h-8 px-3 border border-[var(--border-subtle)] text-xs text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] cursor-pointer"
            >
              Cancel
            </Button>

            {/* Apply Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={handleApplyWallpaperDesign}
              className="h-8 px-4 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md border-0 cursor-pointer"
            >
              Apply Design
            </Button>
          </div>
        </Card>
      ) : showWallpaperDesigner ? (
        <Card 
          variant="panel" 
          padding="sm" 
          className="bg-purple-950/20 border-2 border-purple-500/40 shadow-[0_0_20px_rgba(168,85,247,0.15)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative"
        >
          <div className="flex items-center gap-2">
            <Paintbrush size={16} className="text-purple-400 animate-pulse" />
            <Typography variant="body" className="font-bold text-purple-100 text-sm">Box Wallpaper Designer</Typography>
            <Typography variant="caption" className="text-purple-300/80 hidden lg:inline-block ml-1 font-medium text-xs">Live box theme editor</Typography>
          </div>

          <div className="flex items-center gap-3.5 flex-wrap">
            {/* 1. Base Theme Color */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Color:</span>
              <select
                value={tempBoxDesign.color}
                onChange={(e) => setTempBoxDesign({ ...tempBoxDesign, color: e.target.value })}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                {BASE_COLORS.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>

            {/* 2. Texture Pattern */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Texture:</span>
              <select
                value={tempBoxDesign.texture}
                onChange={(e) => setTempBoxDesign({ ...tempBoxDesign, texture: e.target.value })}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                {TEXTURE_PATTERNS.map(t => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* 3. Style Effect */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-purple-300 tracking-wider">Style:</span>
              <select
                value={tempBoxDesign.style}
                onChange={(e) => setTempBoxDesign({ ...tempBoxDesign, style: e.target.value })}
                className="bg-black/40 border border-purple-500/30 text-purple-100 rounded-lg py-1 px-2 focus:outline-none focus:border-purple-500 text-xs font-bold cursor-pointer"
              >
                {STYLE_EFFECTS.map(s => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>

            {/* Transition to Slot Painting */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowWallpaperDesigner(false);
                setPaintbrushActive(true);
              }}
              className="h-8 px-2.5 bg-purple-950/40 border border-purple-500/35 text-purple-200 text-xs font-bold hover:bg-purple-900/30 flex items-center gap-1 cursor-pointer"
            >
              🎨 Paint Slots
            </Button>

            {/* Unified Reset Dropdown */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowResetDropdown(!showResetDropdown)}
                className="h-8 px-2.5 bg-purple-950/40 border border-purple-500/30 text-purple-200 text-xs font-bold hover:bg-purple-900/30 flex items-center gap-1 cursor-pointer"
                title="Reset customization options"
              >
                Reset... <span className="text-[10px] opacity-70">▼</span>
              </Button>

              {showResetDropdown && (
                <div className="absolute top-9 right-0 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl p-2 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                  <button 
                    type="button"
                    onClick={() => {
                      handleResetBoxWallpaper();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-orange-200 hover:bg-orange-950/20 hover:text-orange-100 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Reset Theme
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      handleClearPaintedSlots();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-950/20 hover:text-red-200 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Clear Slots
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      handleResetEntireBox();
                      setShowResetDropdown(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-red-100 bg-red-950/30 hover:bg-red-950/50 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    Reset Everything
                  </button>
                </div>
              )}
            </div>

            {/* Cancel Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCancelCustomization}
              className="h-8 px-3 border border-[var(--border-subtle)] text-xs text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] cursor-pointer"
            >
              Cancel
            </Button>

            {/* Apply Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={handleApplyWallpaperDesign}
              className="h-8 px-4 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md border-0 cursor-pointer"
            >
              Apply Design
            </Button>
          </div>
        </Card>
      ) : showSortWizard ? (
        <Card 
          variant="panel" 
          padding="sm" 
          className="bg-slate-900 border-2 border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.15)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative"
        >
          <div className="flex items-center gap-2">
            <ArrowUpDown size={16} className="text-cyan-400 animate-pulse" />
            <Typography variant="body" className="font-bold text-cyan-100 text-sm">Sort Wizard</Typography>
            <Typography variant="caption" className="text-cyan-300/80 hidden lg:inline-block ml-1 font-medium text-xs">Organize multiple boxes at once</Typography>
          </div>

          <div className="flex items-center gap-3.5 flex-wrap">
            {/* 1. Inline Box Selector Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto max-w-[280px] lg:max-w-[400px] xl:max-w-[500px] no-scrollbar py-0.5">
              {/* Select All Toggle Pill */}
              <button
                type="button"
                onClick={handleSelectAllBoxes}
                className={`h-7 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer select-none flex items-center justify-center
                  ${boxes.every(b => sortBoxesSelection[b.boxID]) 
                    ? 'border-cyan-500 bg-cyan-950/50 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.2)]' 
                    : 'border-slate-800 bg-slate-950/20 text-slate-400 hover:border-slate-700 hover:text-slate-200'}`}
              >
                All
              </button>

              {boxes.map((b) => {
                const isSelected = !!sortBoxesSelection[b.boxID];
                return (
                  <button
                    key={`sort-chip-${b.boxID}`}
                    type="button"
                    onClick={() => setSortBoxesSelection({ ...sortBoxesSelection, [b.boxID]: !isSelected })}
                    className={`h-7 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider transition-all duration-150 cursor-pointer select-none whitespace-nowrap flex items-center justify-center
                      ${isSelected 
                        ? 'border-cyan-500 bg-cyan-950/40 text-cyan-200 shadow-[0_0_10px_rgba(6,182,212,0.15)] scale-[0.98]' 
                        : 'border-slate-800 bg-slate-950/10 text-slate-400 hover:border-slate-700 hover:text-slate-300'}`}
                  >
                    {b.boxName}
                  </button>
                );
              })}
            </div>

            {/* 2. Sort Parameter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase text-cyan-300 tracking-wider">Sort By:</span>
              <select
                value={sortKeySelection}
                onChange={(e) => setSortKeySelection(e.target.value as any)}
                className="bg-black/40 border border-cyan-500/30 text-cyan-100 rounded-lg py-1 px-2 focus:outline-none focus:border-cyan-500 text-xs font-bold cursor-pointer h-8"
              >
                <option value="name">Name (A-Z)</option>
                <option value="level">Level (High-Low)</option>
                <option value="bst">BST Total (High-Low)</option>
                <option value="type">Primary Type</option>
              </select>
            </div>

            {/* Cancel Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowSortWizard(false);
              }}
              className="h-8 px-3 border border-[var(--border-subtle)] text-xs text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] cursor-pointer"
            >
              Cancel
            </Button>

            {/* Execute Sort Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={handleExecuteSortWizard}
              className="h-8 px-4 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-md border-0 cursor-pointer"
            >
              Execute Sort
            </Button>
          </div>
        </Card>
      ) : (
        <Card variant="surface" padding="sm" className="flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 shadow-sm border border-[var(--border-subtle)]">
          {/* Sort and Wallpaper Designer launchers */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Sorting Wizard Trigger */}
            <Button
              variant="action"
              size="sm"
              onClick={handleOpenSortWizard}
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
              <Paintbrush size={12} className="text-purple-400" />
              Wallpaper Designer
            </Button>
          </div>

          {/* Multi-Select Toggle */}
          <Button 
            variant="outline"
            size="sm"
            onClick={() => {
              setMultiSelectMode(!multiSelectMode);
              setSelectedItems([]);
            }}
            className={`h-8 px-3 text-xs uppercase font-black tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${multiSelectMode ? '!bg-[var(--color-brand)]/20 !border-[var(--color-brand)] !text-[var(--color-brand)] shadow-[0_0_10px_rgba(59,130,246,0.1)]' : 'opacity-70 hover:opacity-100'}`}
          >
            <Copy size={12} /> {multiSelectMode ? 'Cancel Multi' : 'Select Group'}
          </Button>
        </Card>
      )}

      {/* 3. Main Grid Panel (Custom Wallpaper Styles) */}
      <Card 
        variant="panel" 
        padding="md" 
        className={`flex-1 overflow-y-auto transition-all duration-300 relative border-2 ${activeColor.bgClass} ${getStyleEffectClass(previewStyleId, previewColorId)}`}
      >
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
        
        <div className="grid grid-cols-6 gap-2 relative z-10">
          {slots.map((pokemonId, index) => {
            const p = pokemonId ? allPokemon.find(x => x.id === pokemonId) : null;
            const isTarget = heldPokemon && !p;
            
            const isHeld = heldPokemon?.pokemonId === pokemonId && 
                           p !== null && 
                           heldPokemon?.origin?.type === 'BOX' && 
                           heldPokemon?.origin?.boxId === currentBox.boxID;

            const isSelected = selectedItems.some(item => item.pokemonId === pokemonId);

            const slotOverride = isCustomizing ? tempBoxDesign.slots?.[index] : boxWallpaperDesign.slots?.[index];

            // Resolve background class for custom painted slot
            const getSlotBgClass = () => {
              if (slotOverride) {
                const colorId = slotOverride.color;
                if (colorId === 'default') return 'bg-[var(--bg-surface)]/25 border-[var(--border-subtle)]/60 backdrop-blur-sm shadow-inner';
                if (colorId === 'red') return 'bg-gradient-to-br from-red-950/50 to-red-900/30 border-red-500/40 backdrop-blur-sm text-red-100';
                if (colorId === 'green') return 'bg-gradient-to-br from-emerald-950/50 to-green-950/30 border-emerald-500/40 backdrop-blur-sm text-green-100';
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
                  ${isSelected ? '!border-[var(--color-brand)] !ring-2 !ring-[var(--color-brand)] scale-[0.97] shadow-[0_0_15px_rgba(59,130,246,0.3)] !bg-gradient-to-br !from-blue-950/20 !to-indigo-950/20' : ''}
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
                {multiSelectMode && p && (
                  <div className={`absolute top-1 left-1 w-4 h-4 rounded border flex items-center justify-center transition-all z-20 ${isSelected ? 'bg-[var(--color-brand)] border-[var(--color-brand)] text-white shadow-md scale-105' : 'bg-black/40 border-white/20'}`}>
                    {isSelected && <Check size={10} className="stroke-[4px]" />}
                  </div>
                )}
                
                {/* Active Group Placement Indicator on Empty Slots */}
                {multiSelectMode && !p && selectedItems.length > 0 && (
                  <div className="absolute inset-0 bg-[var(--color-brand)]/10 border-2 border-dashed border-[var(--color-brand)]/40 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all shadow-[inset_0_0_10px_rgba(59,130,246,0.1)] z-20">
                    <ArrowDown size={14} className="text-[var(--color-brand)] animate-bounce" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* 4. Sliding Group Operations Action Bar */}
      {multiSelectMode && selectedItems.length > 0 && (
        <Card variant="panel" padding="sm" className="bg-gradient-to-r from-blue-950 to-indigo-950 border-[var(--color-brand)] shadow-[0_0_20px_rgba(0,0,0,0.5)] flex items-center justify-between gap-4 shrink-0 px-4 py-3 border-2 animate-in slide-in-from-bottom-6 duration-200">
          <div className="flex items-center gap-2">
            <div className="bg-[var(--color-brand)]/20 text-[var(--color-brand)] px-2.5 py-1 rounded-lg border border-[var(--color-brand)]/40 font-mono font-bold text-xs">
              {selectedItems.length} SELECTED
            </div>
            <Typography variant="caption" className="text-white/60 hidden sm:block">Click an empty slot to place them starting there!</Typography>
          </div>
          
          <div className="flex items-center gap-2.5">
            {/* Move selected to box selection */}
            <div className="flex items-center gap-1">
              <FolderSync size={14} className="opacity-70 text-cyan-400" />
              <select
                onChange={(e) => {
                  const targetIdx = parseInt(e.target.value);
                  if (!isNaN(targetIdx)) handleMoveGroupToBox(targetIdx);
                  e.target.value = ''; // Reset select
                }}
                className="bg-black/40 border border-white/10 text-white text-xs rounded-lg py-1 px-2 focus:outline-none focus:border-[var(--color-brand)] cursor-pointer"
              >
                <option value="">Move Group To...</option>
                {boxes.map((b, idx) => (
                  idx !== currentBoxIndex ? <option key={b.boxID} value={idx}>{b.boxName}</option> : null
                ))}
              </select>
            </div>

            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => setShowReleaseConfirm(true)}
              className="h-8 px-3 text-xs bg-red-950/40 hover:bg-red-900/30 text-red-300 border border-red-900/40 font-bold hover:text-red-200 flex items-center gap-1.5"
            >
              <Trash2 size={12} /> Release Selected
            </Button>

            <button 
              onClick={() => setSelectedItems([])}
              className="text-white/40 hover:text-white transition-colors p-1"
              title="Clear Selection"
            >
              <X size={16} />
            </button>
          </div>
        </Card>
      )}

      {/* 5. Active Party Row */}
      <Card variant="surface" padding="sm" className="shrink-0 mt-2 border-t-4 border-t-[var(--color-primary)] shadow-md">
        <Typography variant="label" className="mb-2 block text-center uppercase tracking-widest text-[10px] font-bold text-[var(--text-subtle)]">Active Roster</Typography>
        <div className="grid grid-cols-6 gap-2">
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
      

      {/* Alert and Confirmation Dialogs */}
      {alertModal && (
        <AlertModal
          isOpen={alertModal.isOpen}
          onClose={() => setAlertModal(null)}
          title={alertModal.title}
          message={alertModal.message}
        />
      )}

      <ConfirmModal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        onConfirm={handleConfirmCancelCustomization}
        title="Discard Unsaved Design Changes?"
        message="Are you sure you want to discard your unsaved PC Box customizations? Exiting now will lose all temporary wallpaper edits and slot paintbrush changes."
        confirmText="Discard Changes"
        cancelText="Keep Editing"
        isDangerous={true}
      />

      <ConfirmModal
        isOpen={showReleaseConfirm}
        onClose={() => setShowReleaseConfirm(false)}
        onConfirm={handleConfirmReleaseGroup}
        title="Release Pokémon Group"
        message={`Are you sure you want to permanently release all ${selectedItems.length} selected Pokémon? Releasing them removes them completely from this trainer's custody. This action cannot be undone.`}
        confirmText="Release Pokémon"
        cancelText="Cancel"
        isDangerous={true}
      />

    </div>
  );
};
