import React from 'react';
import { Sun, Sparkles, ShieldAlert } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { ENVIRONMENTS } from '../../../constants/compendium';

const SECTIONS = [
  { category: 'weather', label: 'Weather', heading: 'Weather Environments', icon: Sun, text: 'text-[var(--color-warning)]', hover: 'hover:border-[var(--color-warning)]' },
  { category: 'terrain', label: 'Terrain', heading: 'Battle Terrains', icon: Sparkles, text: 'text-[var(--color-success)]', hover: 'hover:border-[var(--color-success)]' },
  { category: 'hazard', label: 'Hazard', heading: 'Entry Hazards', icon: ShieldAlert, text: 'text-[var(--color-danger)]', hover: 'hover:border-[var(--color-danger)]' },
];

export const CompendiumWeatherTab: React.FC = () => {
  return (
    <div className="space-y-12">
      {SECTIONS.map((sec, i) => (
        <section key={sec.category} className={i > 0 ? 'pt-4' : undefined}>
          <Typography variant="h2" className={`mb-6 flex items-center gap-3 font-extrabold text-2xl ${sec.text}`}>
            <sec.icon size={28} />
            {sec.heading}
          </Typography>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {ENVIRONMENTS.filter(e => e.category === sec.category).map(f => (
              <div key={f.id} className={`bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-3xl p-6 relative overflow-hidden group transition-colors ${sec.hover}`}>
                <f.icon className={`absolute -bottom-6 -right-6 w-48 h-48 opacity-5 -rotate-12 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 ${f.color}`} />
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6 border-b border-[var(--border-subtle)] pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl bg-[var(--bg-surface)] shadow-inner ${f.color}`}><f.icon size={24} /></div>
                      <div>
                        <Typography variant="h3" className="text-xl font-bold text-[var(--text-core)]">{f.name}</Typography>
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase tracking-wider">{sec.label}</Typography>
                      </div>
                    </div>
                  </div>
                  <Typography variant="body" className="text-sm leading-relaxed text-[var(--text-subtle)]">
                    {f.desc}
                  </Typography>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
