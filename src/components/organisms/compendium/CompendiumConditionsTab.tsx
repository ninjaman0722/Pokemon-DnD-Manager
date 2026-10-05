import React from 'react';
import { ShieldAlert, Activity } from 'lucide-react';
import { Typography } from '../../atoms/Typography';
import { STATIC_CONDITIONS } from '../../../constants/compendium';

export const CompendiumConditionsTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <Typography variant="h2" className="mb-6 flex items-center gap-3 text-[var(--color-danger)] font-extrabold text-2xl">
        <ShieldAlert size={28} />
        Status Conditions
      </Typography>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {STATIC_CONDITIONS.map(c => (
           <div key={c.id} className="bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-3xl overflow-hidden flex flex-col shadow-lg">
              <div 
                className="h-16 flex items-center justify-between px-6 shadow-inner relative"
                style={{ backgroundColor: c.color }}
              >
                 <div className="absolute inset-0 bg-white/10 mix-blend-overlay"></div>
                 <Typography variant="h3" className="text-xl font-black text-[var(--color-on-condition)] relative z-10">{c.name}</Typography>
                 <Activity className="text-[var(--color-on-condition)] relative z-10" size={24} />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex gap-2 mb-4">
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase text-white shadow-sm" style={{ backgroundColor: c.color }}>
                    {c.abbr}
                  </span>
                  {c.isVolatile && <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-[var(--bg-surface)] text-[var(--text-subtle)] border border-[var(--border-subtle)] shadow-sm">VOLATILE</span>}
                </div>
                
                <Typography variant="body" className="text-sm text-[var(--text-subtle)] mb-6 flex-1 leading-relaxed">{c.desc}</Typography>
                
                <div className="grid grid-cols-2 gap-3 bg-[var(--bg-surface)] rounded-xl p-3 border border-[var(--border-subtle)]">
                   <div>
                     <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1 block">Cure</Typography>
                     <Typography variant="body" className="text-xs font-bold text-[var(--text-core)]">{c.cure}</Typography>
                   </div>
                   <div>
                     <Typography variant="caption" className="text-[10px] font-bold text-[var(--text-subtle)] uppercase mb-1 block">Catch Modifier</Typography>
                     <Typography variant="body" className="text-xs font-bold text-[var(--color-warning)]">{c.catchModifier === 0 ? 'None' : `${c.catchModifier}`}</Typography>
                   </div>
                </div>
              </div>
           </div>
        ))}
      </div>
    </div>
  );
};
