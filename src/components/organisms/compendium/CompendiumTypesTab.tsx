import React, { useMemo } from 'react';
import { Swords, Shield } from 'lucide-react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { TYPE_COLORS, MATCHUPS, TYPE_LIST } from '../../../constants/compendium';

interface CompendiumTypesTabProps {
  selectedAttackType: string;
}

export const CompendiumTypesTab: React.FC<CompendiumTypesTabProps> = ({
  selectedAttackType,
}) => {
  // Type Matchup lookup helper
  const selectedTypeMatchups = useMemo(() => {
    return MATCHUPS[selectedAttackType] || { double_to: [], half_to: [], zero_to: [] };
  }, [selectedAttackType]);

  const defenderMatchups = useMemo(() => {
    const defenseMultipliers: Record<string, number> = {};
    TYPE_LIST.forEach(atk => {
      defenseMultipliers[atk] = 1;
      const match = MATCHUPS[atk];
      if (match) {
        if (match.double_to.includes(selectedAttackType)) defenseMultipliers[atk] = 2;
        if (match.half_to.includes(selectedAttackType)) defenseMultipliers[atk] = 0.5;
        if (match.zero_to.includes(selectedAttackType)) defenseMultipliers[atk] = 0;
      }
    });

    return defenseMultipliers;
  }, [selectedAttackType]);

  return (
    <div className="space-y-6">
      <Card variant="panel" padding="lg" elevation={1}>
        <Typography variant="h2" className="mb-4">
          Matchups for <strong style={{ color: TYPE_COLORS[selectedAttackType] }}>{selectedAttackType}</strong> Type
        </Typography>
        
        <div className="space-y-6">
          {/* Offensive Matchups */}
          <div>
            <Typography variant="h3" className="text-[var(--color-success)] mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1">
              <Swords size={18} />
              Offensive: Attacking as {selectedAttackType}
            </Typography>
            
            <div className="space-y-3">
              <div>
                <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">Super Effective (2x Damage)</Typography>
                <div className="flex flex-wrap gap-2">
                  {selectedTypeMatchups.double_to.length > 0 ? (
                    selectedTypeMatchups.double_to.map(t => (
                      <Typography component="span" key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                        {t}
                      </Typography>
                    ))
                  ) : (
                    <Typography variant="caption" className="italic opacity-50">None</Typography>
                  )}
                </div>
              </div>

              <div>
                <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">Not Very Effective (0.5x Damage)</Typography>
                <div className="flex flex-wrap gap-2">
                  {selectedTypeMatchups.half_to.length > 0 ? (
                    selectedTypeMatchups.half_to.map(t => (
                      <Typography component="span" key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                        {t}
                      </Typography>
                    ))
                  ) : (
                    <Typography variant="caption" className="italic opacity-50">None</Typography>
                  )}
                </div>
              </div>

              <div>
                <Typography variant="label" className="mb-1 text-[10px] block font-black uppercase opacity-60">No Effect (0x Damage)</Typography>
                <div className="flex flex-wrap gap-2">
                  {selectedTypeMatchups.zero_to.length > 0 ? (
                    selectedTypeMatchups.zero_to.map(t => (
                      <Typography component="span" key={t} style={{ backgroundColor: TYPE_COLORS[t] }} className="px-3 py-1 rounded-xl text-white font-bold text-xs tracking-wider uppercase shadow-sm">
                        {t}
                      </Typography>
                    ))
                  ) : (
                    <Typography variant="caption" className="italic opacity-50">None</Typography>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Defensive Matchups */}
          <div>
            <Typography variant="h3" className="text-purple-400 mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1">
              <Shield size={18} />
              Defensive: Defending as {selectedAttackType}
            </Typography>

            <div className="space-y-4">
              <div>
                <Typography variant="label" className="mb-1.5 text-[10px] block font-black uppercase opacity-60">Damage Multipliers from incoming attacks</Typography>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Object.entries(defenderMatchups).map(([t, mult]) => (
                    <div key={t} className="flex justify-between items-center bg-black/20 p-2.5 rounded-xl border border-[var(--border-subtle)]">
                      <Typography component="span" style={{ color: TYPE_COLORS[t] }} className="font-bold text-xs uppercase tracking-wider">{t}</Typography>
                      <Typography component="span" className={`font-mono font-black text-xs px-2 py-0.5 rounded ${mult === 2 ? 'bg-[var(--color-danger)]/20 text-[var(--color-danger)]' : mult === 0.5 ? 'bg-[var(--color-success)]/20 text-[var(--color-success)]' : mult === 0 ? 'bg-[var(--bg-surface)]/20 text-[var(--text-core)]' : 'bg-transparent text-[var(--text-core)]'}`}>
                        {mult === 0.5 ? '½x' : `${mult}x`}
                      </Typography>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

        </div>
      </Card>
    </div>
  );
};
