import React from 'react';
import { Typography } from '../../atoms/Typography';
import { Card } from '../../atoms/Card';
import { SectionHeader } from '../../molecules/PageHeader';
import { ENVIRONMENTS } from '../../../constants/compendium';

const SECTIONS = [
  { category: 'weather', heading: 'Weather Environments' },
  { category: 'terrain', heading: 'Battle Terrains' },
  { category: 'hazard', heading: 'Entry Hazards' },
];

export const CompendiumWeatherTab: React.FC = () => (
  <div className="flex flex-col gap-6">
    {SECTIONS.map((sec) => {
      const entries = ENVIRONMENTS.filter(e => e.category === sec.category);
      return (
        <section key={sec.category}>
          <SectionHeader title={sec.heading} count={entries.length} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {entries.map(f => (
              <Card key={f.id} variant="panel" padding="md" className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <f.icon size={20} className={`shrink-0 ${f.color}`} />
                  <Typography component="h3" className="text-card text-[var(--text-core)]">{f.name}</Typography>
                </div>
                <Typography component="p" className="text-body text-[var(--text-subtle)]">{f.desc}</Typography>
              </Card>
            ))}
          </div>
        </section>
      );
    })}
  </div>
);
