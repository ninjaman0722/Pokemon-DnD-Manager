import React from 'react';
import { Mountain, ShieldPlus, Sparkles, type LucideIcon } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { Card } from '../../atoms/Card';
import { Tag } from '../../atoms/Tag';
import { SectionHeader } from '../../molecules/PageHeader';
import { ENVIRONMENTS } from '../../../constants/compendium';

/** A campaign's Field editor docs: custom_environments (`type` weather / terrain / room), custom_hazards, custom_side_conditions. */
export interface CustomFieldDocs {
  environments?: any[];
  hazards?: any[];
  side_conditions?: any[];
}

type Entry = { id: string; name: string; desc: string; icon: LucideIcon; color: string; isCustom?: boolean };

const SECTIONS: { category: string; heading: string; icon: LucideIcon }[] = [
  { category: 'weather', heading: 'Weather Environments', icon: Sparkles },
  { category: 'terrain', heading: 'Battle Terrains', icon: Mountain },
  { category: 'room', heading: 'Rooms', icon: Sparkles },
  { category: 'hazard', heading: 'Entry Hazards', icon: Mountain },
  { category: 'side_condition', heading: 'Side Conditions', icon: ShieldPlus },
];

const customOf = (custom: CustomFieldDocs, category: string): any[] =>
  category === 'hazard' ? custom.hazards || []
    : category === 'side_condition' ? custom.side_conditions || []
      : (custom.environments || []).filter((d) => (d.type || 'weather') === category);

/** The official field effects, then the campaign's own of each kind (a section with nothing in it is left out). */
export const CompendiumWeatherTab: React.FC<{ custom?: CustomFieldDocs }> = ({ custom = {} }) => (
  <div className="flex flex-col gap-6">
    {SECTIONS.map((sec) => {
      const entries: Entry[] = [
        ...ENVIRONMENTS.filter(e => e.category === sec.category),
        ...customOf(custom, sec.category).map((d) => ({
          id: `custom-${d.id}`, name: String(d.name || ''), desc: String(d.description || ''), icon: sec.icon,
          color: 'text-[var(--text-subtle)]', isCustom: true,
        })),
      ];
      if (entries.length === 0) return null;
      return (
        <section key={sec.category}>
          <SectionHeader title={sec.heading} count={entries.length} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {entries.map(f => (
              <Card key={f.id} variant="panel" padding="md" className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <f.icon size={20} className={`shrink-0 ${f.color}`} />
                  <Typography component="h3" className="text-card text-[var(--text-core)] flex-1">{f.name}</Typography>
                  {f.isCustom && <Tag>Campaign</Tag>}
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
