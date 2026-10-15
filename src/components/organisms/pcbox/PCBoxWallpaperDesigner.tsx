import React, { useState } from 'react';
import { Paintbrush } from 'lucide-react';
import type { WallpaperDesign } from '../../../schema';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { BASE_COLORS, TEXTURE_PATTERNS, STYLE_EFFECTS } from './wallpaperOptions';

interface PCBoxWallpaperDesignerProps {
  design: WallpaperDesign;
  onChange: (design: WallpaperDesign) => void;
  onPaintSlots: () => void;
  onResetTheme: () => void;
  onClearSlots: () => void;
  onResetEverything: () => void;
  onCancel: () => void;
  onApply: () => void;
}

/** Toolbar for editing the current box's wallpaper (colour, texture, style) before applying it. */
export const PCBoxWallpaperDesigner: React.FC<PCBoxWallpaperDesignerProps> = ({
  design, onChange, onPaintSlots, onResetTheme, onClearSlots, onResetEverything, onCancel, onApply,
}) => {
  const [showResetDropdown, setShowResetDropdown] = useState(false);

  return (
    <Card variant="panel"
      padding="sm"
      className="bg-[var(--bg-panel)] border-2 border-[var(--bg-panel)]/30 shadow-[var(--shadow-card)] flex flex-wrap items-center justify-between gap-3 shrink-0 py-2.5 px-4 rounded-xl animate-in slide-in-from-top-4 duration-200 z-30 relative" elevation={1}>
      <div className="flex items-center gap-2">
        <Paintbrush size={16} className="text-[var(--text-core)] animate-pulse" />
        <Typography variant="body" className="font-bold text-[var(--text-core)] text-sm">Box Wallpaper Designer</Typography>
        <Typography variant="caption" className="text-[var(--text-subtle)] hidden lg:inline-block ml-1 font-medium text-xs">Live box theme editor</Typography>
      </div>

      <div className="flex items-center gap-3.5 flex-wrap">
        {/* 1. Base Theme Color */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Color:</Typography>
          <Select
            value={design.color}
            onChange={(e) => onChange({ ...design, color: e.target.value })}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            {BASE_COLORS.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </Select>
        </div>

        {/* 2. Texture Pattern */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Texture:</Typography>
          <Select
            value={design.texture}
            onChange={(e) => onChange({ ...design, texture: e.target.value })}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            {TEXTURE_PATTERNS.map(t => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </Select>
        </div>

        {/* 3. Style Effect */}
        <div className="flex items-center gap-1.5">
          <Typography variant="label" className="text-[var(--text-core)]">Style:</Typography>
          <Select
            value={design.style}
            onChange={(e) => onChange({ ...design, style: e.target.value })}
            fullWidth={false}
            className="font-bold text-xs h-8"
          >
            {STYLE_EFFECTS.map(s => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </Select>
        </div>

        {/* Transition to Slot Painting */}
        <Button
          variant="secondary"
          size="sm"
          onClick={onPaintSlots}
          className="h-8 px-2.5 bg-[var(--bg-surface)]/40 border border-[var(--border-subtle)] text-[var(--text-core)] text-xs font-bold hover:bg-[var(--bg-surface)]/30 flex items-center gap-1 cursor-pointer"
        >
          🎨 Paint Slots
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
                  onResetTheme();
                  setShowResetDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs [var(--color-primary)] hover:bg-[var(--bg-surface)]/30 hover:text-[var(--color-primary)] rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
              >
                Reset Theme
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearSlots();
                  setShowResetDropdown(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger)]/20 hover:text-[var(--color-danger)] rounded-lg transition-colors font-bold flex items-center gap-1.5 cursor-pointer"
              >
                Clear Slots
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetEverything();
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
          variant="ghost"
          size="sm"
          onClick={onCancel}
          className="h-8 px-3 border border-[var(--border-subtle)] text-xs text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] cursor-pointer"
        >
          Cancel
        </Button>

        {/* Apply Button */}
        <Button
          variant="primary"
          size="sm"
          onClick={onApply}
          className="h-8 px-4 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-on-primary)] font-bold text-xs shadow-md border-0 cursor-pointer"
        >
          Apply Design
        </Button>
      </div>
    </Card>
  );
};
