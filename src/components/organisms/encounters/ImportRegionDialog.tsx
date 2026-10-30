// 'Import region' (DOCS/encounters/DESIGN.md §5, phase 5): pick a game, and its region is built from Bulbapedia's
// per-location encounter tables (the build-time files in engine/data/regions; nothing is fetched from Bulbapedia).
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { REGION_GAMES } from '../../../utils/regionImport';
import { levellingOf } from '../../../utils/levelling';
import { Modal } from '../../atoms/Modal';
import { Button } from '../../atoms/Button';
import { Select } from '../../atoms/Select';
import { Typography } from '../../atoms/Typography';
import { BulbapediaCredit } from '../../molecules/BulbapediaCredit';

interface Props {
  campaign: Record<string, any> | null | undefined;
  onImport: (game: string) => Promise<void> | void;
  onClose: () => void;
}

export const ImportRegionDialog: React.FC<Props> = ({ campaign, onImport, onClose }) => {
  const [game, setGame] = useState(REGION_GAMES[0]?.game || '');
  const [busy, setBusy] = useState(false);
  const picked = REGION_GAMES.find(g => g.game === game);
  const relative = levellingOf(campaign).levelling_mode === 'party_level';
  const run = async () => {
    setBusy(true);
    try { await onImport(game); onClose(); } finally { setBusy(false); }
  };
  return (
    <Modal isOpen onClose={onClose} title="Import region" maxWidth="lg">
      <div className="flex flex-col gap-3" data-testid="import-region">
        <Typography component="p" className="text-body text-[var(--text-subtle)]">
          Builds a region from a game's real encounter tables: each location becomes a location, each table (grass, surfing,
          fishing rods, caves, Headbutt, biomes) a section, with the game's rates as weights. You can edit everything afterwards.
        </Typography>
        <div>
          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Game</Typography>
          <Select aria-label="Game" value={game} onChange={e => setGame(e.target.value)}>
            {REGION_GAMES.map(g => <option key={g.game} value={g.game}>{g.label} ({g.region}, {g.locations} locations)</option>)}
          </Select>
        </div>
        <Typography component="p" className="text-meta text-[var(--text-subtle)]">
          {relative
            ? 'Levels: this campaign uses the party level, so each section’s levels become offsets from its median level.'
            : 'Levels: the game’s level ranges, as fixed levels.'}
          {' '}Time-of-day rates become conditions. Wild bans still apply.
        </Typography>
        <BulbapediaCredit />
        <div className="flex justify-end gap-2">
          <Button variant="action" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={run} disabled={!picked || busy}><Download size={16} /> {busy ? 'Importing…' : `Import ${picked?.region || ''}`}</Button>
        </div>
      </div>
    </Modal>
  );
};
