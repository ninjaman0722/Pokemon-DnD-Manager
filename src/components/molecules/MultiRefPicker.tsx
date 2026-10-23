import React from 'react';
import { X } from 'lucide-react';
import AutocompleteInput from './AutocompleteInput';
import { Button } from '../atoms/Button';
import { displayName } from '../../utils/slug';

interface MultiRefPickerProps {
  /** the stored ids (an old comma string shows as one entry until the campaign migrates) */
  value: unknown;
  onChange: (ids: string[]) => void;
  /** the picker's options: entry ids, shown by their names */
  sourceList: string[];
  placeholder?: string;
  /** PokéAPI kinds take only a listed id; engine-named kinds (statuses) also take a typed engine name */
  idsOnly?: boolean;
}

/** A multi-select of entry ids (a multi-`ref` rule parameter, IDS_PLAN 3c): search by name, store the ids. */
export const MultiRefPicker: React.FC<MultiRefPickerProps> = ({ value, onChange, sourceList, placeholder, idsOnly = true }) => {
  const ids = Array.isArray(value) ? value.map(String) : typeof value === 'string' && value ? [value] : [];
  const add = (id: string) => { if (id && !ids.includes(id)) onChange([...ids, id]); };
  return (
    <div className="flex flex-col gap-1 w-full">
      {ids.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {ids.map(id => (
            <Button key={id} variant="outline" size="sm" className="gap-1 min-h-11" aria-label={`Remove ${displayName(id)}`} onClick={() => onChange(ids.filter(x => x !== id))}>
              {displayName(id)}
              <X size={14} />
            </Button>
          ))}
        </div>
      )}
      <AutocompleteInput key={ids.join('|')} value="" idsOnly={idsOnly} onSelect={add} placeholder={placeholder} sourceList={sourceList.filter(o => !ids.includes(o))} className="w-full" />
    </div>
  );
};

export default MultiRefPicker;
