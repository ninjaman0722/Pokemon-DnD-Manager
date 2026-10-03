import React from 'react';
import { Sun, Sparkles, ShieldAlert } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { ENVIRONMENTS } from '../../../constants/compendium';

export const CompendiumWeatherTab: React.FC = () => {
  return (
    <div className="space-y-12">
      
      {/* Weather Section */}
      <section>
        <Typography variant="h2" className="mb-6 flex items-center gap-3 text-[var(--color-warning)] font-extrabold text-2xl">
          <Sun size={28} />
          Weather Environments
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ENVIRONMENTS.filter(e => e.category === 'weather').map(f => (
             <div key={f.id} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-3xl p-6 relative overflow-hidden group hover:border-[var(--color-warning)] transition-colors">
                <f.icon className={`absolute -bottom-6 -right-6 w-48 h-48 opacity-5 -rotate-12 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 ${f.color}`} />
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6 border-b border-[var(--border-subtle)] pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl bg-[var(--bg-surface)] shadow-inner ${f.color}`}><f.icon size={24} /></div>
                      <div>
                        <Typography variant="h3" className="text-xl font-bold text-[var(--text-core)]">{f.name}</Typography>
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase tracking-wider">Weather</Typography>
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

      {/* Terrains Section */}
      <section className="pt-4">
        <Typography variant="h2" className="mb-6 flex items-center gap-3 text-[var(--color-success)] font-extrabold text-2xl">
          <Sparkles size={28} />
          Battle Terrains
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ENVIRONMENTS.filter(e => e.category === 'terrain').map(f => (
             <div key={f.id} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-3xl p-6 relative overflow-hidden group hover:border-[var(--color-success)] transition-colors">
                <f.icon className={`absolute -bottom-6 -right-6 w-48 h-48 opacity-5 -rotate-12 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 ${f.color}`} />
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6 border-b border-[var(--border-subtle)] pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl bg-[var(--bg-surface)] shadow-inner ${f.color}`}><f.icon size={24} /></div>
                      <div>
                        <Typography variant="h3" className="text-xl font-bold text-[var(--text-core)]">{f.name}</Typography>
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase tracking-wider">Terrain</Typography>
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

      {/* Hazards Section */}
      <section className="pt-4">
        <Typography variant="h2" className="mb-6 flex items-center gap-3 text-[var(--color-danger)] font-extrabold text-2xl">
          <ShieldAlert size={28} />
          Entry Hazards
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {ENVIRONMENTS.filter(e => e.category === 'hazard').map(f => (
             <div key={f.id} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-3xl p-6 relative overflow-hidden group hover:border-[var(--color-danger)] transition-colors">
                <f.icon className={`absolute -bottom-6 -right-6 w-48 h-48 opacity-5 -rotate-12 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 ${f.color}`} />
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-6 border-b border-[var(--border-subtle)] pb-4">
                    <div className="flex items-center gap-3">
                      <div className={`p-3 rounded-2xl bg-[var(--bg-surface)] shadow-inner ${f.color}`}><f.icon size={24} /></div>
                      <div>
                        <Typography variant="h3" className="text-xl font-bold text-[var(--text-core)]">{f.name}</Typography>
                        <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase tracking-wider">Hazard</Typography>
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

    </div>
  );
};
