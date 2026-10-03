import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PCBoxPaintbrushToolbar } from '../PCBoxPaintbrushToolbar';

const meta: Meta<typeof PCBoxPaintbrushToolbar> = {
    title: 'Molecules/PCBoxPaintbrushToolbar',
    component: PCBoxPaintbrushToolbar,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof PCBoxPaintbrushToolbar>;

export const InteractiveToolbar: Story = {
    render: (args) => {
        const [color, setColor] = useState('default');
        const [texture, setTexture] = useState('none');
        const [style, setStyle] = useState('solid');
        const [badge, setBadge] = useState('none');
        const [resetDropdown, setResetDropdown] = useState(false);

        return (
            <div className="p-10 bg-[var(--bg-surface)] min-h-[300px]">
                <PCBoxPaintbrushToolbar
                    {...args}
                    paintColor={color}
                    setPaintColor={setColor}
                    paintTexture={texture}
                    setPaintTexture={setTexture}
                    paintStyle={style}
                    setPaintStyle={setStyle}
                    paintBadge={badge}
                    setPaintBadge={setBadge}
                    showResetDropdown={resetDropdown}
                    setShowResetDropdown={setResetDropdown}
                />
            </div>
        );
    },
    args: {
        paintbrushActive: true,
        setPaintbrushActive: () => console.log('Toggled paintbrush'),
        setShowWallpaperDesigner: () => console.log('Opening wallpaper designer'),
        handleResetBoxWallpaper: () => console.log('Reset wallpaper'),
        handleClearPaintedSlots: () => console.log('Cleared slots'),
        handleResetEntireBox: () => console.log('Reset entire box'),
        handleCancelCustomization: () => console.log('Canceled'),
        handleApplyWallpaperDesign: () => console.log('Applied design'),
    },
};