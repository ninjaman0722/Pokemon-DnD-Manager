import React from 'react';
import { X } from 'lucide-react';
import { Button } from '../atoms/Button';

interface ConditionToggleProps {
  condition: string;
  isActive: boolean;
  onToggle: () => void;
  className?: string;
}

export const ConditionToggle: React.FC<ConditionToggleProps> = ({ condition, isActive, onToggle, className = '' }) => {
  return (
    <Button 
      variant={isActive ? 'danger' : 'action'}
      onClick={onToggle}
      className={`px-2 py-1 text-[10px] uppercase tracking-widest flex items-center gap-1 shrink-0 ${className}`}
    >
      {condition}
      {isActive && <X size={10} className="ml-0.5" />}
    </Button>
  );
};
