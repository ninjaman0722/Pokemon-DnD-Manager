import React from 'react';
import { Typography } from '../../atoms/Typography';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { SectionHeader } from '../../molecules/PageHeader';
import { STATIC_CONDITIONS } from '../../../constants/compendium';

export const CompendiumConditionsTab: React.FC = () => (
  <section>
    <SectionHeader title="Status conditions" count={STATIC_CONDITIONS.length} />
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {STATIC_CONDITIONS.map(c => (
        <Card key={c.id} variant="panel" padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Typography component="h3" className="text-card text-[var(--text-core)]">{c.name}</Typography>
            <div className="flex gap-1.5">
              {/* The condition's own colour, as on its status pill in battle (StatusTag). */}
              <Typography component="span" className="inline-flex items-center h-5 px-1.5 rounded-chip text-label uppercase text-[var(--color-on-condition)]" style={{ backgroundColor: c.color }}>{c.abbr}</Typography>
              {c.isVolatile && <Tag>Volatile</Tag>}
            </div>
          </div>
          <Typography component="p" className="text-body text-[var(--text-subtle)] flex-1">{c.desc}</Typography>
          <div className="grid grid-cols-2 gap-px rounded-control overflow-hidden border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
            <div className="p-card-sm bg-[var(--bg-surface)]">
              <Typography component="div" className="text-label uppercase text-[var(--text-subtle)]">Cure</Typography>
              <div className="text-body text-[var(--text-core)]">{c.cure}</div>
            </div>
            <div className="p-card-sm bg-[var(--bg-surface)]">
              <Typography component="div" className="text-label uppercase text-[var(--text-subtle)]">Catch modifier</Typography>
              <div className="text-body tabular-nums text-[var(--text-core)]">{c.catchModifier === 0 ? 'None' : `${c.catchModifier}`}</div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  </section>
);
