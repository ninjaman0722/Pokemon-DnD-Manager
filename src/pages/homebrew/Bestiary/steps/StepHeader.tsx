import React from 'react';
import { Typography } from '../../../../components/atoms/Typography';

/** The title of one Bestiary editor step: text-section + a one-line description (was a 36px h2 per step). */
export const StepHeader: React.FC<{ title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }> = ({ title, description, actions }) => (
  <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
    <div className="min-w-0">
      <Typography component="h2" className="text-section text-[var(--text-core)]">{title}</Typography>
      {description && <Typography component="p" className="text-body text-[var(--text-subtle)]">{description}</Typography>}
    </div>
    {actions}
  </div>
);
