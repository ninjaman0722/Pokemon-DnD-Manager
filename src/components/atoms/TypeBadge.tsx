import React from 'react';
import { TYPE_COLORS } from '../../utils/constants';

// Coloured pill for a Pokémon/move type. Unknown (custom) types fall back to Normal.
export const TypeBadge: React.FC<{ type: string }> = ({ type }) => (
  <span className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider shadow-sm ${TYPE_COLORS[type?.toLowerCase()] || TYPE_COLORS.normal}`}>
    {type}
  </span>
);
