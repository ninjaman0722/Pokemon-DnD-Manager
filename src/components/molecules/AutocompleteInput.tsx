import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { Input } from '../atoms/Input';
import { rankedMatches } from '../../utils/search';
import { displayName, isHomebrewId } from '../../utils/slug';

// Options are ids (official slugs, homebrew 'hb-…'): show and match their labels, select the id.
const shownRaw = (v: unknown) => (isHomebrewId(v) ? displayName(String(v)) : String(v ?? ''));

interface AutocompleteInputProps {
    value: string; // The current display value
    onChange?: (val: string) => void;
    onSelect: (val: string) => void;
    placeholder?: string;
    sourceList: string[];
    className?: string;
    /** The value is an entry id: typing only filters, and only a listed option (or text matching one's name) is selected. */
    idsOnly?: boolean;
}

const AutocompleteInput: React.FC<AutocompleteInputProps> = ({ 
    value, 
    onChange, 
    onSelect, 
    placeholder, 
    sourceList,
    className = "",
    idsOnly = false
}) => {
    const shown = (v: unknown) => (idsOnly && v ? displayName(String(v)) : shownRaw(v));
    const [inputValue, setInputValue] = useState(() => shown(value));
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [isFiltering, setIsFiltering] = useState(false);
    const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    // Sync external value changes to local input state
    useEffect(() => {
        setInputValue(shown(value));
        setIsFiltering(false);
    }, [value]);

    useEffect(() => {
        if (!isFiltering) {
            setSuggestions(sourceList);
        } else {
            const strVal = String(inputValue ?? '').toLowerCase();
            const filtered = rankedMatches(sourceList.filter(p => typeof p === 'string'), strVal, p => displayName(p).toLowerCase());
            setSuggestions(filtered);
        }
    }, [inputValue, sourceList, isFiltering]);

    useEffect(() => {
        setActiveSuggestionIndex(0);
    }, [suggestions]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
                setIsFiltering(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!showSuggestions) setShowSuggestions(true);
            else setActiveSuggestionIndex(prev => Math.min(prev + 1, suggestions.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveSuggestionIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (showSuggestions && suggestions.length > 0) {
                handleSelect(suggestions[activeSuggestionIndex]);
            } else if (inputValue.trim() !== '') {
                const typed = inputValue.trim().toLowerCase();
                const match = idsOnly ? sourceList.find(o => o.toLowerCase() === typed || displayName(o).toLowerCase() === typed) : inputValue;
                if (match) handleSelect(match);
                else { setInputValue(shown(value)); setIsFiltering(false); setShowSuggestions(false); }
            }
        } else if (e.key === 'Escape') {
            setShowSuggestions(false);
            setIsFiltering(false);
            setInputValue(shown(value)); // Revert
        }
    };

    const handleSelect = (itemName: string) => {
        setInputValue(shown(itemName));
        setIsFiltering(false);
        onSelect(itemName);
        setShowSuggestions(false);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputValue(e.target.value);
        setIsFiltering(true);
        setShowSuggestions(true);
        if (onChange && !idsOnly) onChange(e.target.value);
        if (idsOnly && e.target.value === '') onSelect(''); // clearing the box clears the value
    };

    return (
        <div className="relative w-full" ref={containerRef}>
            <div 
                className="relative flex items-center cursor-pointer"
                onClick={() => {
                    if (!showSuggestions) {
                        setIsFiltering(false);
                    }
                    setShowSuggestions(!showSuggestions);
                }}
            >
                <Input
                    type="text"
                    value={inputValue}
                    onChange={handleInputChange}
                    onFocus={(e) => {
                        e.target.select();
                        setIsFiltering(false);
                        setShowSuggestions(true);
                    }}
                    placeholder={placeholder}
                    className={className || "w-full cursor-pointer"}
                    onKeyDown={handleKeyDown}
                    slotProps={{
                        // Room for the chevron inside the box (pr on the root pushed it outside the border).
                        input: { className: 'pr-9' },
                        htmlInput: {
                            role: "combobox",
                            "aria-autocomplete": "list",
                            "aria-expanded": showSuggestions,
                            "aria-label": placeholder || "Search options",
                        }
                    }}
                />
                <div className="absolute right-3 text-[var(--text-subtle)] pointer-events-none">
                    <ChevronDown size={14} />
                </div>
            </div>
            {showSuggestions && suggestions.length > 0 && (
                <ul role="listbox" className="absolute z-[100] w-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-control mt-1 max-h-48 overflow-y-auto shadow-pop">
                    {suggestions.map((itemName, index) => (
                        <li
                            key={itemName}
                            role="option"
                            aria-selected={index === activeSuggestionIndex}
                            onMouseDown={(e) => {
                                e.preventDefault(); // Prevents input onBlur
                                handleSelect(itemName);
                            }}
                            className={`px-3 py-2 cursor-pointer capitalize text-sm transition-colors ${
                                index === activeSuggestionIndex 
                                    ? 'bg-[var(--color-primary)]/80 text-[var(--color-on-primary)] font-bold' 
                                    : 'text-[var(--text-core)] hover:bg-[var(--bg-surface)]'
                            }`}
                        >
                            {displayName(itemName)}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default AutocompleteInput;