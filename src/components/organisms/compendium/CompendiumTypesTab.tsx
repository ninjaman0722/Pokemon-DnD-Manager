import React, { useState, useEffect, useMemo } from 'react';
import { Swords, Shield } from 'lucide-react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Select } from '../../atoms/Select';
import { TYPE_COLORS, MATCHUPS, TYPE_LIST } from '../../../constants/compendium';

interface CompendiumTypesTabProps {
  selectedAttackType: string;
}

export const CompendiumTypesTab: React.FC<CompendiumTypesTabProps> = ({
  selectedAttackType,
}) => {
  const [type1, setType1] = useState(selectedAttackType || 'Normal');
  const [type2, setType2] = useState('None');

  useEffect(() => {
    if (selectedAttackType) {
      setType1(selectedAttackType);
    }
  }, [selectedAttackType]);

  // Type Matchup lookup helper
  const selectedTypeMatchups = useMemo(() => {
    return MATCHUPS[type1] || { double_to: [], half_to: [], zero_to: [] };
  }, [type1]);

  const defenderMatchups = useMemo(() => {
    const defenseMultipliers: Record<string, number> = {};
    TYPE_LIST.forEach(atk => {
      let mult1 = 1;
      const match1 = MATCHUPS[atk];
      if (match1) {
        if (match1.double_to.includes(type1)) mult1 = 2;
        if (match1.half_to.includes(type1)) mult1 = 0.5;
        if (match1.zero_to.includes(type1)) mult1 = 0;
      }

      let mult2 = 1;
      if (type2 && type2 !== 'None') {
        if (match1) {
          if (match1.double_to.includes(type2)) mult2 = 2;
          if (match1.half_to.includes(type2)) mult2 = 0.5;
          if (match1.zero_to.includes(type2)) mult2 = 0;
        }
      }

      defenseMultipliers[atk] = mult1 * mult2;
    });

    return defenseMultipliers;
  }, [type1, type2]);

  return (
    <div className="space-y-6">
      <Card variant="panel" padding="lg" elevation={1}>
        <div className="flex justify-between items-center mb-4">
          <Typography variant="h2">
            Matchups & Defense Calculator
          </Typography>
          <button 
            type="button"
            onClick={() => { setType1('Normal'); setType2('None'); }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] text-[var(--text-subtle)] hover:text-[var(--text-core)] transition-all"
          >
            Reset Calculator
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 bg-[var(--bg-surface)] p-4 rounded-2xl border border-[var(--border-subtle)]">
          <div>
            <Typography variant="label" className="mb-1 block text-xs font-black uppercase opacity-60">Move Category</Typography>
            <Select native className="min-h-[44px]">
              <option value="all">All Categories</option>
              <option value="physical">Physical</option>
              <option value="special">Special</option>
            </Select>
          </div>
          <div>
            <Typography variant="label" className="mb-1 block text-xs font-black uppercase opacity-60">Primary Type</Typography>
            <Select value={type1} onChange={(e) => setType1(e.target.value)} native className="min-h-[44px]">
              {TYPE_LIST.map(t => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>
          <div>
            <Typography variant="label" className="mb-1 block text-xs font-black uppercase opacity-60">Secondary Type</Typography>
            <Select value={type2} onChange={(e) => setType2(e.target.value)} native className="min-h-[44px]">
              <option value="None">None</option>
              {TYPE_LIST.map(t => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>
        </div>

        <div className="space-y-6">
          {/* Offensive Matchups */}
          <div>
            <Typography variant="h3" className="text-[var(--color-success)] mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1">
              <Swords size={18} />
              Offensive: Attacking as {type1}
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
              Defensive: Defending as {type1}{type2 !== 'None' ? ` / ${type2}` : ''}
            </Typography>

            <div className="space-y-4">
              <div>
                <Typography variant="label" className="mb-1.5 text-[10px] block font-black uppercase opacity-60">Damage Multipliers from incoming attacks</Typography>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Object.entries(defenderMatchups).map(([t, mult]) => (
                    <div key={t} className="flex justify-between items-center bg-black/20 p-2.5 rounded-xl border border-[var(--border-subtle)]">
                      <Typography component="span" style={{ color: TYPE_COLORS[t] }} className="font-bold text-xs uppercase tracking-wider">{t}</Typography>
                      <Typography component="span" className={`font-mono font-black text-xs px-2 py-0.5 rounded ${mult >= 2 ? 'bg-[var(--color-danger)]/20 text-[var(--color-danger)]' : mult < 1 && mult > 0 ? 'bg-[var(--color-success)]/20 text-[var(--color-success)]' : mult === 0 ? 'bg-[var(--bg-surface)]/20 text-[var(--text-core)]' : 'bg-transparent text-[var(--text-core)]'}`}>
                        {mult === 0.25 ? '¼x' : mult === 0.5 ? '½x' : `${mult}x`}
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
