import React from 'react';
import { Paintbrush } from 'lucide-react';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';
import { Button } from '../atoms/Button';

interface PCBoxPaintbrushToolbarProps {
  paintbrushActive: boolean;
  paintColor: string;
  setPaintColor: (val: string) => void;
  paintTexture: string;
  setPaintTexture: (val: string) => void;
  paintStyle: string;
  setPaintStyle: (val: string) => void;
  paintBadge: string;
  setPaintBadge: (val: string) => void;
  setPaintbrushActive: (val: boolean) => void;
  setShowWallpaperDesigner: (val: boolean) => void;
  showResetDropdown: boolean;
  setShowResetDropdown: (val: boolean) => void;
  handleResetBoxWallpaper: () => void;
  handleClearPaintedSlots: () => void;
  handleResetEntireBox: () => void;
  handleCancelCustomization: () => void;
  handleApplyWallpaperDesign: () => void;
}

export const PCBoxPaintbrushToolbar: React.FC<PCBoxPaintbrushToolbarProps> = ({
  paintbrushActive,
  paintColor,
  setPaintColor,
  paintTexture,
  setPaintTexture,
  paintStyle,
  setPaintStyle,
  paintBadge,
  setPaintBadge,
  setPaintbrushActive,
  setShowWallpaperDesigner,
  showResetDropdown,
  setShowResetDropdown,
  handleResetBoxWallpaper,
  handleClearPaintedSlots,
  handleResetEntireBox,
  handleCancelCustomization,
  handleApplyWallpaperDesign,
}) => {
  if (!paintbrushActive) return null;

  return (
    <Card variant="panel"
      padding="sm"
      className="bg-[var(--bg-panel)] border-2 border-[var(--bg-panel)]/30 shadow-[var(--shadow-card)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative" elevation={1}>
      <div className="flex items-center gap-2">
        <Paintbrush size={16} className="text-[var(--color-primary)] animate-pulse" />
        <Typography variant="body" className="font-bold text-[var(--text-core)] text-sm">Slot Paintbrush Tool</Typography>
        <Typography variant="caption" className="text-[var(--text-subtle)] hidden lg:inline-block ml-1 font-medium text-xs">Click slots in the box to paint them!</Typography>
      </div>

      <div className="flex items-center gap-3.5 flex-wrap">
        {/* 1. Brush Color */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Color:</Typography>
          <Select
            value={paintColor}
            onChange={(e) => setPaintColor(e.target.value)}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            <option value="default">Default / Eraser</option>
            <option value="red">Magma Red</option>
            <option value="green">Forest Green</option>
            <option value="blue">Ocean Blue</option>
            <option value="purple">Misty Purple</option>
            <option value="pink">Cyber Pink</option>
            <option value="orange">Amber Orange</option>
          </Select>
        </div>

        {/* 2. Brush Texture */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Texture:</Typography>
          <Select
            value={paintTexture}
            onChange={(e) => setPaintTexture(e.target.value)}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            <option value="none">Plain / None</option>
            <option value="dots">Retro Dots</option>
            <option value="stripes">Retro Scanlines</option>
            <option value="grid">Synthwave Grid</option>
          </Select>
        </div>

        {/* 3. Brush Border Style */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Style:</Typography>
          <Select
            value={paintStyle}
            onChange={(e) => setPaintStyle(e.target.value)}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            <option value="solid">Clean Border</option>
            <option value="glow">Outer Glow</option>
            <option value="cyber">Glowing Cyber Brackets</option>
          </Select>
        </div>

        {/* 4. Slot Badge */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Badge:</Typography>
          <Select
            value={paintBadge}
            onChange={(e) => setPaintBadge(e.target.value)}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            <option value="none">None</option>
            <option value="star">Star ⭐</option>
            <option value="heart">Heart ❤️</option>
            <option value="skull">Skull 💀</option>
            <option value="trophy">Trophy 🏆</option>
          </Select>
        </div>

        {/* Transition to Wallpaper Editor */}
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setPaintbrushActive(false);
            setShowWallpaperDesigner(true);
          }}
          className="h-8 px-2.5 bg-[var(--bg-surface)]/40 border border-[var(--border-subtle)] text-[var(--text-core)] text-xs font-bold hover:bg-[var(--bg-surface)]/30 flex items-center gap-1 cursor-pointer"
        >
          🖼️ Wallpaper Editor
        </Button>

        {/* Unified Reset Dropdown */}
        <div className="relative">
          <Button
            variant="action"
            size="sm"
            onClick={() => setShowResetDropdown(!showResetDropdown)}
            className="h-8 px-2.5 bg-[var(--bg-surface)]/40 border border-[var(--border-subtle)] text-[var(--text-core)] text-xs font-bold hover:bg-[var(--bg-surface)]/30 flex items-center gap-1 cursor-pointer"
            title="Reset customization options"
          >
            Reset... <Typography component="span" className="text-[10px] opacity-70">▼</Typography>
          </Button>

          {showResetDropdown && (
            <div className="absolute top-9 right-0 w-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl p-2 z-50 space-y-1 animate-in fade-in zoom-in-95 duration-100">
              <button
                type="button"
                onClick={() => {
                  handleResetBoxWallpaper();
                  setShowResetDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs [var(--color-primary)] hover:bg-[var(--bg-surface)]/30 hover:text-[var(--color-primary)] rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
              >
                Reset Theme
              </button>
              <button
                type="button"
                onClick={() => {
                  handleClearPaintedSlots();
                  setShowResetDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger)]/20 hover:text-[var(--color-danger)] rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
              >
                Clear Slots
              </button>
              <button
                type="button"
                onClick={() => {
                  handleResetEntireBox();
                  setShowResetDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs text-[var(--color-danger)] bg-[var(--color-danger)]/30 hover:bg-[var(--color-danger)]/50 rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
              >
                Reset Everything
              </button>
            </div>
          )}
        </div>

        {/* Cancel Button */}
        <Button
          variant="action"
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
          className="h-8 px-4 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-on-primary)] font-bold text-xs shadow-md border-0 cursor-pointer"
        >
          Apply Design
        </Button>
      </div>
    </Card>
  );
};
