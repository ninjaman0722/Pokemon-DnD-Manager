import React, { useState, useEffect, useRef } from 'react';

interface AutocompleteInputProps {
    value: string;
    onChange: (val: string) => void;
    onSelect: (val: string) => void;
    placeholder?: string;
    sourceList: string[];
    className?: string;
}

const AutocompleteInput: React.FC<AutocompleteInputProps> = ({ 
    value, 
    onChange, 
    onSelect, 
    placeholder, 
    sourceList,
    className = "" 
}) => {
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (value.length > 0 && sourceList.length > 0) {
            const filtered = sourceList
                .filter(p => p.toLowerCase().replace(/-/g, ' ').includes(value.toLowerCase()))
                .slice(0, 10);
            setSuggestions(filtered);
            setShowSuggestions(true);
        } else {
            setSuggestions([]);
            setShowSuggestions(false);
        }
    }, [value, sourceList]);

    useEffect(() => {
        setActiveSuggestionIndex(0);
    }, [suggestions]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveSuggestionIndex(prev => Math.min(prev + 1, suggestions.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveSuggestionIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (suggestions.length > 0) {
                onSelect(suggestions[activeSuggestionIndex]);
                setShowSuggestions(false);
            } else if (value.trim() !== '') {
                onSelect(value);
                setShowSuggestions(false);
            }
        } else if (e.key === 'Escape') {
            setShowSuggestions(false);
        }
    };

    const handleSelect = (itemName: string) => {
        onSelect(itemName);
        setShowSuggestions(false);
    };

    return (
        <div className="relative w-full" ref={containerRef}>
            <input
                type="text"
                value={value}
                onChange={e => onChange(e.target.value)}
                placeholder={placeholder}
                className={className || "w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg py-2 px-3 text-[var(--text-core)] focus:outline-none focus:border-blue-500"}
                onKeyDown={handleKeyDown}
            />
            {showSuggestions && suggestions.length > 0 && (
                <ul className="absolute z-50 w-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-md mt-1 max-h-48 overflow-y-auto shadow-2xl">
                    {suggestions.map((itemName, index) => (
                        <li
                            key={itemName}
                            onClick={() => handleSelect(itemName)}
                            className={`px-3 py-2 cursor-pointer capitalize text-sm transition-colors ${
                                index === activeSuggestionIndex 
                                    ? 'bg-blue-600 text-white font-bold' 
                                    : 'text-[var(--text-core)] hover:bg-[var(--bg-surface)]'
                            }`}
                        >
                            {itemName.replace(/-/g, ' ')}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default AutocompleteInput;