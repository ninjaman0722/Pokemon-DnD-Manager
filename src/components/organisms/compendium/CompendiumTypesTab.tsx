import React, { useState, useEffect, useMemo } from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Select } from '../../atoms/Select';
import { getMatchups, getTypeList } from '../../../constants/compendium';
import { displayName } from '../../../utils/slug';
import { getTypeMultiplier } from '../../../engine/TypeDictionary';
import { Button } from '../../atoms/Button';
import { SectionHeader } from '../../molecules/PageHeader';
import { TypeBadge } from '../../atoms/TypeBadge';

/** The offensive matchup rows: label and getMatchups field */
const MATCHUP_ROWS = [
  ['Super Effective (2x Damage)', 'double_to'],
  ['Not Very Effective (0.5x Damage)', 'half_to'],
  ['No Effect (0x Damage)', 'zero_to']
] as const;

interface CompendiumTypesTabProps {
  selectedAttackType: string;
  /** Type options: official then the campaign's own (useTypeOptions). */
  typeList?: string[];
}

export const CompendiumTypesTab: React.FC<CompendiumTypesTabProps> = ({
  selectedAttackType,
  typeList = getTypeList(),
}) => {
  const [type1, setType1] = useState(selectedAttackType || 'Normal');
  const [type2, setType2] = useState('None');

  useEffect(() => {
    if (selectedAttackType) {
      setType1(selectedAttackType);
    }
  }, [selectedAttackType]);

  // typeList changes when the campaign's types arrive (their matchups come from the synced registry)
  const selectedTypeMatchups = useMemo(() => getMatchups(type1), [type1, typeList]); // eslint-disable-line react-hooks/exhaustive-deps

  // Incoming damage multiplier from each attacking type against type1 (/ type2).
  const defenderTypes = type2 && type2 !== 'None' ? [type1, type2] : [type1];
  const defenderMatchups = Object.fromEntries(typeList.map(atk => [atk, getTypeMultiplier(atk, defenderTypes)]));

  const label = (text: string) => <Typography variant="label" className="mb-1 block">{text}</Typography>;
  const multClass = (mult: number) => mult >= 2 ? 'text-[var(--color-danger)]' : mult === 0 ? 'text-[var(--text-subtle)]' : mult < 1 ? 'text-[var(--color-success)]' : 'text-[var(--text-core)]';

  return (
    <Card variant="panel" padding="lg" className="flex flex-col gap-6">
      <SectionHeader
        title="Matchups and defence"
        className="mb-0"
        actions={<Button variant="ghost" size="sm" onClick={() => { setType1('Normal'); setType2('None'); }}>Reset calculator</Button>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          {label('Primary type')}
          <Select aria-label="Primary type" value={type1} onChange={(e) => setType1(e.target.value)} native>
            {typeList.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
          </Select>
        </div>
        <div>
          {label('Secondary type')}
          <Select aria-label="Secondary type" value={type2} onChange={(e) => setType2(e.target.value)} native>
            <option value="None">None</option>
            {typeList.map(t => <option key={t} value={t}>{displayName(t)}</option>)}
          </Select>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <Typography component="h3" className="text-card text-[var(--text-core)]">Attacking as {displayName(type1)}</Typography>
        {MATCHUP_ROWS.map(([text, key]) => (
          <div key={key}>
            {label(text)}
            <div className="flex flex-wrap gap-1.5">
              {selectedTypeMatchups[key].length > 0
                ? selectedTypeMatchups[key].map(t => <TypeBadge key={t} type={t} />)
                : <Typography component="span" className="text-meta text-[var(--text-subtle)]">None</Typography>}
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <Typography component="h3" className="text-card text-[var(--text-core)]">Defending as {type1}{type2 !== 'None' ? ` / ${type2}` : ''}</Typography>
        {label('Damage taken from each attacking type')}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {Object.entries(defenderMatchups).map(([t, mult]) => (
            <div key={t} className="flex justify-between items-center gap-2 min-h-11 px-3 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <TypeBadge type={t} />
              <Typography component="span" className={`text-body font-semibold tabular-nums ${multClass(mult)}`}>
                {mult === 0.25 ? '¼x' : mult === 0.5 ? '½x' : `${mult}x`}
              </Typography>
            </div>
          ))}
        </div>
      </section>
    </Card>
  );
};
