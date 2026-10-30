// 'Start from template' (DOCS/encounters/DESIGN.md §5, phase 6): the DM's saved region templates (users/{uid}/
// region_templates). Starting one copies its locations and sections into this campaign as a new region; the campaign's
// bans still apply there (banned species stay in the pools, marked 'Hidden in this campaign').
import React, { useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import type { RegionTemplate } from '../../../firebase/regionTemplates';
import { Modal } from '../../atoms/Modal';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';

interface Props {
  templates: RegionTemplate[];
  onStart: (t: RegionTemplate) => Promise<void> | void;
  onDelete: (t: RegionTemplate) => Promise<void> | void;
  onClose: () => void;
}

const count = (t: RegionTemplate) => {
  const sections = t.locations.reduce((n, l) => n + (l.sections?.length || 0), 0);
  return `${t.locations.length} location${t.locations.length === 1 ? '' : 's'} · ${sections} section${sections === 1 ? '' : 's'}`;
};

export const RegionTemplatesDialog: React.FC<Props> = ({ templates, onStart, onDelete, onClose }) => {
  const [busy, setBusy] = useState('');
  const start = async (t: RegionTemplate) => {
    setBusy(t.id);
    try { await onStart(t); onClose(); } finally { setBusy(''); }
  };
  return (
    <Modal isOpen onClose={onClose} title="Start from template" maxWidth="lg">
      <div className="flex flex-col gap-2" data-testid="region-templates">
        <Typography component="p" className="text-body text-[var(--text-subtle)]">
          Your saved regions, from any of your campaigns. Starting one copies it here as a new region. This campaign’s bans
          still apply: banned Pokémon stay in the pools, marked Hidden in this campaign.
        </Typography>
        {[...templates].sort((a, b) => a.name.localeCompare(b.name)).map(t => (
          <Card key={t.id} variant="well" padding="sm" className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-0">
              <Typography component="span" className="block truncate text-body font-semibold text-[var(--text-core)]">{t.name}</Typography>
              <Typography component="span" className="block text-meta text-[var(--text-subtle)]">{count(t)}</Typography>
            </div>
            <Button variant="primary" size="sm" aria-label={`Start from ${t.name}`} disabled={!!busy} onClick={() => start(t)}><Copy size={16} /> {busy === t.id ? 'Copying…' : 'Start'}</Button>
            <Button variant="ghost" className="w-11 min-w-11 h-11 p-0 shrink-0 hover:!text-[var(--color-danger)]" aria-label={`Delete template ${t.name}`} onClick={() => onDelete(t)}><Trash2 size={16} /></Button>
          </Card>
        ))}
        {!templates.length && (
          <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No templates yet. Use “Save as template” on a region to keep a copy for other campaigns.</Typography></Card>
        )}
      </div>
    </Modal>
  );
};
