import React from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import IconButton from '@mui/material/IconButton';
import { Typography } from '../atoms/Typography';

export interface SplitViewProps {
  leftPanel: React.ReactNode;
  rightPanel: React.ReactNode;
  isOpen: boolean;
  closeRight: () => void;
  emptyMessage?: string;
}

export const SplitView: React.FC<SplitViewProps> = ({
  leftPanel,
  rightPanel,
  isOpen,
  closeRight,
  emptyMessage = "Select an entry to view its details.",
}) => {
  return (
    <div className="flex h-[calc(100vh-260px)] md:h-[calc(100vh-200px)] w-full relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] shadow-inner">
      <div className={`flex-1 flex flex-col h-full bg-[var(--bg-surface)] overflow-y-auto scrollbar-hide pb-24 md:pb-0 ${isOpen ? 'hidden md:flex' : 'flex'}`}>
        {leftPanel}
      </div>
      <aside 
        className={`absolute md:static inset-0 z-40 bg-[var(--bg-panel)] flex flex-col transition-transform duration-300 ease-in-out shadow-2xl md:w-[20rem] lg:w-[25rem] xl:w-[28.125rem] md:border-l md:border-[var(--border-subtle)] ${isOpen ? 'translate-x-0 md:flex' : 'translate-x-full md:translate-x-0 md:hidden lg:flex'}`}
      >
        {isOpen ? (
          <div className="flex flex-col h-full overflow-hidden relative">
            <IconButton 
              onClick={closeRight} 
              className="absolute top-4 left-4 z-50 w-11 h-11 bg-[var(--bg-surface)]/40 hover:bg-[var(--bg-surface)]/60 rounded-full text-[var(--text-core)] backdrop-blur-sm md:hidden transition-colors border border-[var(--text-core)]/10"
              aria-label="Close detail panel"
            >
              <ArrowLeft size={20} />
            </IconButton>
            <div className="flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-0">
               {rightPanel}
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center bg-[var(--bg-panel)]">
            <div className="w-20 h-20 bg-[var(--bg-surface)] rounded-full flex items-center justify-center border border-[var(--border-subtle)] shadow-inner mb-4">
              <Search size={32} className="text-[var(--color-nord3)]" />
            </div>
            <Typography variant="body" className="font-medium text-sm text-[var(--text-subtle)]">{emptyMessage}</Typography>
          </div>
        )}
      </aside>
    </div>
  );
};
