import React from 'react';
import { Typography } from '../atoms/Typography';
import { HABITAT_META } from '../../engine/habitats';

// The credit DATA_SOURCES.md requires on every screen that shows habitat or encounter-location data, and in Settings >
// Credits. The links come from habitats.json's _meta (the licence and the attribution), not retyped.
const url = (text: string, fallback: string) => text.match(/https?:\/\/[^\s)]+/)?.[0] ?? fallback;
const BULBAPEDIA = url(HABITAT_META.attribution, 'https://bulbapedia.bulbagarden.net');
const LICENCE = url(HABITAT_META.licence, 'https://creativecommons.org/licenses/by-nc-sa/2.5/');
const link = 'underline text-[var(--text-core)] hover:text-[var(--color-primary)]';

export const BulbapediaCredit: React.FC<{ className?: string }> = ({ className = '' }) => (
  <Typography component="p" className={`text-meta text-[var(--text-subtle)] ${className}`} title={HABITAT_META.attribution} data-testid="bulbapedia-credit">
    Habitat and encounter-location data from <a className={link} href={BULBAPEDIA} target="_blank" rel="noreferrer">Bulbapedia</a>, licensed
    under <a className={link} href={LICENCE} target="_blank" rel="noreferrer">CC BY-NC-SA 2.5</a>.
  </Typography>
);
