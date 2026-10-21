import React from 'react';
import { Check } from 'lucide-react';
import { Typography } from '../atoms/Typography';
import { Card } from '../atoms/Card';

interface FormSectionProps {
  title: React.ReactNode;
  /** One line under the title in meta text. */
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * A section of a long editor form (SYSTEM.md §8): a text-section title with an optional one-line description,
 * separated from the section above by a 1px rule. No icon, no colour: the forms used big h3s with coloured icons.
 */
export const FormSection: React.FC<FormSectionProps> = ({ title, description, actions, children, className = '' }) => (
  <section className={`border-t border-[var(--border-subtle)] pt-6 mt-8 first-of-type:border-t-0 first-of-type:pt-0 first-of-type:mt-2 ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
      <div className="min-w-0">
        <Typography component="h2" className="text-section text-[var(--text-core)]">{title}</Typography>
        {description && <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-0.5">{description}</Typography>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
    {children}
  </section>
);

interface FieldGroupProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

/** A group of related fields inside a FormSection or a sidebar: a well with a card title. */
export const FieldGroup: React.FC<FieldGroupProps> = ({ title, description, actions, children, className = '' }) => (
  <Card variant="well" padding="md" className={className}>
    {(title || actions) && (
      <div className={`flex flex-wrap items-center justify-between gap-2 ${children ? 'mb-3' : ''}`}>
        <div className="min-w-0">
          {title && <Typography component="h3" className="text-card text-[var(--text-core)]">{title}</Typography>}
          {description && <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-0.5">{description}</Typography>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </Card>
);

interface ToggleChipProps {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
  'aria-label'?: string;
  className?: string;
}

/** A pressed / not-pressed chip for multi-select pickers (type matchups, status immunities, flags). 44px on touch. */
export const ToggleChip: React.FC<ToggleChipProps> = ({ pressed, onClick, children, className = '', ...rest }) => (
  <button
    type="button"
    aria-pressed={pressed}
    aria-label={rest['aria-label']}
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-9 pointer-coarse:min-h-11 px-3 rounded-control border text-meta font-semibold cursor-pointer transition-colors ${pressed
      ? 'bg-[var(--bg-raised)] border-[var(--color-primary)] text-[var(--text-core)]'
      : 'border-[var(--border-subtle)] text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)]'} ${className}`}
  >
    {pressed && <Check size={14} className="text-[var(--color-primary)] shrink-0" />}
    {children}
  </button>
);
