import React from 'react';
import { Sun, Sparkles, ShieldAlert } from 'lucide-react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { ENVIRONMENTS } from '../../../constants/compendium';

export const CompendiumWeatherTab: React.FC = () => {
  return (
    <div className="space-y-6">
      
      {/* Weather Section */}
      <div>
        <Typography variant="h2" className="mb-4 flex items-center gap-2 text-yellow-400">
          <Sun size={22} />
          Weather Environments
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ENVIRONMENTS.filter(e => e.category === 'weather').map(e => (
            <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`} elevation={1}>
              <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                <e.icon size={24} className="text-white opacity-85" />
              </div>
              <div>
                <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Terrains Section */}
      <div className="pt-4 border-t border-[var(--border-subtle)]">
        <Typography variant="h2" className="mb-4 flex items-center gap-2 text-[var(--color-success)]">
          <Sparkles size={22} />
          Battle Terrains
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ENVIRONMENTS.filter(e => e.category === 'terrain').map(e => (
            <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`} elevation={1}>
              <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                <e.icon size={24} className="text-white opacity-85" />
              </div>
              <div>
                <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Hazards Section */}
      <div className="pt-4 border-t border-[var(--border-subtle)]">
        <Typography variant="h2" className="mb-4 flex items-center gap-2 text-[var(--color-danger)]">
          <ShieldAlert size={22} />
          Entry Hazards
        </Typography>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ENVIRONMENTS.filter(e => e.category === 'hazard').map(e => (
            <Card key={e.id} variant="panel" className={`relative bg-gradient-to-br ${e.color} border border-[var(--border-subtle)] overflow-hidden p-5 flex gap-4`} elevation={1}>
              <div className="w-12 h-12 bg-black/30 rounded-2xl flex items-center justify-center shrink-0 border border-white/10 shadow-inner">
                <e.icon size={24} className="text-white opacity-85" />
              </div>
              <div>
                <Typography variant="h3" className="font-black mb-1">{e.name}</Typography>
                <Typography variant="body" color="subtle" className="text-xs leading-relaxed">{e.desc}</Typography>
              </div>
            </Card>
          ))}
        </div>
      </div>

    </div>
  );
};
