import React from 'react';
import { PCBoxToolbar, LabelledSelect, PCBoxResetMenu } from './PCBoxToolbar';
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

/** Paint single box slots: pick a colour, texture, border style and corner badge, then tap slots. */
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
    <PCBoxToolbar
      title="Paint slots"
      hint="Tap a slot in the box to paint it."
      onCancel={handleCancelCustomization}
      onApply={handleApplyWallpaperDesign}
      applyLabel="Apply design"
    >
      <LabelledSelect label="Colour" value={paintColor} onChange={setPaintColor}>
        <option value="default">Default (eraser)</option>
        <option value="red">Magma Red</option>
        <option value="green">Forest Green</option>
        <option value="blue">Ocean Blue</option>
        <option value="purple">Misty Purple</option>
        <option value="pink">Cyber Pink</option>
        <option value="orange">Amber Orange</option>
      </LabelledSelect>
      <LabelledSelect label="Texture" value={paintTexture} onChange={setPaintTexture}>
        <option value="none">None</option>
        <option value="dots">Retro Dots</option>
        <option value="stripes">Retro Scanlines</option>
        <option value="grid">Synthwave Grid</option>
      </LabelledSelect>
      <LabelledSelect label="Style" value={paintStyle} onChange={setPaintStyle}>
        <option value="solid">Clean Border</option>
        <option value="glow">Outer Glow</option>
        <option value="cyber">Cyber Brackets</option>
      </LabelledSelect>
      <LabelledSelect label="Badge" value={paintBadge} onChange={setPaintBadge}>
        <option value="none">None</option>
        <option value="star">Star</option>
        <option value="heart">Heart</option>
        <option value="skull">Skull</option>
        <option value="trophy">Trophy</option>
      </LabelledSelect>
      <Button
        variant="action"
        size="sm"
        onClick={() => {
          setPaintbrushActive(false);
          setShowWallpaperDesigner(true);
        }}
      >
        Wallpaper
      </Button>
      <PCBoxResetMenu
        open={showResetDropdown}
        onOpenChange={setShowResetDropdown}
        onResetTheme={handleResetBoxWallpaper}
        onClearSlots={handleClearPaintedSlots}
        onResetEverything={handleResetEntireBox}
      />
    </PCBoxToolbar>
  );
};
