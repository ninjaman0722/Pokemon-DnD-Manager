import React from 'react';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { Badge } from '../../atoms/Badge';
import { STATIC_CONDITIONS } from '../../../constants/compendium';

export const CompendiumConditionsTab: React.FC = () => {
  return (
    <div className="space-y-4">
      {STATIC_CONDITIONS.map(c => (
        <Card key={c.id} variant="panel" padding="md" className="border-l-4" style={{ borderLeftColor: c.color }} elevation={1}>
          <div className="flex justify-between items-start gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <Typography component="span" style={{ backgroundColor: c.color }}
                  className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase text-white shadow-sm">
                  {c.abbr}
                </Typography>
                <Typography variant="h3" className="font-extrabold">{c.name}</Typography>
                {c.isVolatile && <Badge variant="default" className="text-[10px]">VOLATILE</Badge>}
              </div>
              
              <Typography variant="body" color="subtle" className="text-sm mb-4 leading-relaxed">
                {c.desc}
              </Typography>

              <div className="grid grid-cols-2 gap-4 text-xs bg-black/10 p-3 rounded-xl border border-[var(--border-subtle)]">
                <div>
                  <Typography component="span" className="opacity-50 block uppercase text-[9px] font-bold">Cure Trigger</Typography>
                  <Typography component="span" className="font-bold">{c.cure}</Typography>
                </div>
                <div>
                  <Typography component="span" className="opacity-50 block uppercase text-[9px] font-bold">Catch DC Modifier</Typography>
                  <Typography component="span" className="font-bold text-yellow-400">{c.catchModifier === 0 ? 'None' : `${c.catchModifier}`}</Typography>
                </div>
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};
