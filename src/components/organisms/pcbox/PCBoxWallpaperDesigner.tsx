import React from 'react';
import type { WallpaperDesign } from '../../../schema';
import { Button } from '../../atoms/Button';
import { PCBoxToolbar, LabelledSelect, PCBoxResetMenu } from '../../molecules/PCBoxToolbar';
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
}) => (
  <PCBoxToolbar title="Box wallpaper" hint="Changes preview live." onCancel={onCancel} onApply={onApply} applyLabel="Apply design">
    <LabelledSelect label="Colour" value={design.color} onChange={(color) => onChange({ ...design, color })}>
      {BASE_COLORS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
    </LabelledSelect>
    <LabelledSelect label="Texture" value={design.texture} onChange={(texture) => onChange({ ...design, texture })}>
      {TEXTURE_PATTERNS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
    </LabelledSelect>
    <LabelledSelect label="Style" value={design.style} onChange={(style) => onChange({ ...design, style })}>
      {STYLE_EFFECTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
    </LabelledSelect>
    <Button variant="action" size="sm" onClick={onPaintSlots}>Paint slots</Button>
    <PCBoxResetMenu onResetTheme={onResetTheme} onClearSlots={onClearSlots} onResetEverything={onResetEverything} />
  </PCBoxToolbar>
);
