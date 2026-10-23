import React from 'react';
import { Typography } from '../../atoms/Typography';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { StatusTag } from '../../atoms/StatusTag';
import { SectionHeader } from '../../molecules/PageHeader';
import { STATIC_CONDITIONS } from '../../../constants/compendium';

type ConditionCard = (typeof STATIC_CONDITIONS)[number] & { isCustom?: boolean };

/** A campaign's Condition Clinic doc as a card: its abbreviation, colour, cure text and catch DC modifier. */
const customConditionCard = (d: any): ConditionCard => ({
  id: `custom-${d.id || d.name}`,
  name: String(d.name || ''),
  abbr: String(d.abbreviation || d.name || '').slice(0, 3).toUpperCase(),
  color: typeof d.color_hex === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(d.color_hex) ? d.color_hex : 'var(--color-status-fnt)',
  isVolatile: !!d.is_volatile,
  cure: String(d.cure_condition || '—'),
  catchModifier: Number(d.catch_dc_modifier) || 0,
  desc: String(d.description || ''),
  isCustom: true,
});

/** The official conditions, then the campaign's own (`custom`: its custom_conditions docs). */
export const CompendiumConditionsTab: React.FC<{ custom?: any[] }> = ({ custom = [] }) => {
  const cards: ConditionCard[] = [...STATIC_CONDITIONS, ...custom.map(customConditionCard)];
  return (
  <section>
    <SectionHeader title="Status conditions" count={cards.length} />
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      {cards.map(c => (
        <Card key={c.id} variant="panel" padding="md" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <Typography component="h3" className="text-card text-[var(--text-core)]">{c.name}</Typography>
            <div className="flex gap-1.5">
              {/* The condition's own colour, as on its status pill in battle (StatusTag). */}
              <StatusTag status={c.name} abbreviation={c.abbr} color={c.color} />
              {c.isVolatile && <Tag>Volatile</Tag>}
              {c.isCustom && <Tag>Campaign</Tag>}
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
};
