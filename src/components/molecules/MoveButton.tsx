import React, { useEffect, useState } from 'react';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { Typography } from '../atoms/Typography';
import { Card } from '../atoms/Card';
import { TYPE_COLORS, TYPE_HEX_COLORS } from '../../utils/constants';

interface MoveButtonProps {
  moveId: string | null;
  onClick?: () => void;
  className?: string;
}

export const MoveButton: React.FC<MoveButtonProps> = ({ moveId, onClick, className = '' }) => {
  const [moveData, setMoveData] = useState<any>(null);

  useEffect(() => {
    if (!moveId) return;
    import('../../utils/pokeApi').then(({ fetchMoveData }) => {
      fetchMoveData(moveId).then(setMoveData).catch(() => {});
    });
  }, [moveId]);

  if (!moveId) {
    return (
      <Card padding="sm" variant="surface" className={`border-dashed flex items-center justify-center py-3 min-h-[3.25rem] ${className}`} elevation={1}>
        <Typography variant="caption" className="italic">Empty Slot</Typography>
      </Card>
    );
  }

  if (!moveData) {
    return (
      <Button 
        variant="action"
        onClick={onClick}
        className={`flex-col justify-center items-center py-3 min-h-[3.25rem] w-full ${className}`}
      >
        <Typography variant="label" className="truncate max-w-full block">
          {moveId.replace(/-/g, ' ')}
        </Typography>
        <Typography variant="caption" className="font-mono mt-0.5">Loading...</Typography>
      </Button>
    );
  }

  const typeKey = moveData.type?.toLowerCase();
  const typeColor = typeKey && TYPE_HEX_COLORS[typeKey] ? TYPE_HEX_COLORS[typeKey] : null;

  const cardStyle: React.CSSProperties = typeColor
    ? {
        border: `2px solid ${typeColor}2a`,
        background: `linear-gradient(135deg, var(--bg-panel) 75%, ${typeColor}0d 100%)`,
        boxShadow: `0 2px 8px ${typeColor}10`,
      }
    : {};

  return (
    <Button 
      variant="action"
      onClick={onClick}
      style={cardStyle}
      className={`flex-col justify-between py-3 min-h-[3.25rem] w-full p-2 h-auto hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 ${className}`}
    >
      <div className="flex justify-between items-start w-full mb-1">
        <Typography variant="label" className="truncate mr-2 capitalize">
          {moveData.name}
        </Typography>
        <Badge variant="type" color={TYPE_COLORS[typeKey] || 'bg-[var(--bg-surface)] text-white'}>
          {moveData.type}
        </Badge>
      </div>
      <div className="flex justify-between items-center w-full text-[10px] font-mono opacity-70">
        <Typography variant="caption" as="span" className="font-mono">PP {moveData.pp}</Typography>
        <Typography variant="caption" as="span" className="font-mono">{moveData.category === 'status' ? '— PWR' : `${moveData.power || 0} PWR`}</Typography>
      </div>
    </Button>
  );
};
