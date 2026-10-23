import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AutocompleteInput from '../AutocompleteInput';

describe('AutocompleteInput Molecule Component', () => {
  const sourceList = ['Pikachu', 'Bulbasaur', 'Charmander', 'Squirtle'];
  let onSelect: any;
  let onChange: any;

  beforeEach(() => {
    onSelect = vi.fn();
    onChange = vi.fn();
  });

  it('renders input with value and placeholder', () => {
    render(
      <AutocompleteInput
        value="Pikachu"
        onSelect={onSelect}
        onChange={onChange}
        placeholder="Search Pokemon"
        sourceList={sourceList}
      />
    );

    const input = screen.getByPlaceholderText('Search Pokemon') as HTMLInputElement;
    expect(input.value).toBe('Pikachu');
  });

  it('filters and displays suggestions as user types', async () => {
    render(
      <AutocompleteInput
        value=""
        onSelect={onSelect}
        onChange={onChange}
        placeholder="Search Pokemon"
        sourceList={sourceList}
      />
    );

    const input = screen.getByPlaceholderText('Search Pokemon');
    await userEvent.type(input, 'ch');

    // Suggestions: Pikachu, Charmander
    expect(screen.getByText('Pikachu')).toBeInTheDocument();
    expect(screen.getByText('Charmander')).toBeInTheDocument();
    expect(screen.queryByText('Bulbasaur')).not.toBeInTheDocument();
  });

  it('calls onSelect when suggestion is clicked', async () => {
    render(
      <AutocompleteInput
        value=""
        onSelect={onSelect}
        onChange={onChange}
        placeholder="Search Pokemon"
        sourceList={sourceList}
      />
    );

    const input = screen.getByPlaceholderText('Search Pokemon');
    await userEvent.type(input, 'bul');

    const suggestion = screen.getByText('Bulbasaur');
    fireEvent.mouseDown(suggestion);

    expect(onSelect).toHaveBeenCalledWith('Bulbasaur');
  });

  it('supports arrow keys and enter to navigate suggestions', async () => {
    render(
      <AutocompleteInput
        value=""
        onSelect={onSelect}
        onChange={onChange}
        placeholder="Search Pokemon"
        sourceList={sourceList}
      />
    );

    const input = screen.getByPlaceholderText('Search Pokemon');
    await userEvent.type(input, 'ch'); // Charmander (starts with 'ch') ranks before Pikachu

    // Press ArrowDown to select first suggestion (Pikachu is 0, ArrowDown highlights it or moves to next)
    // Looking at ArrowDown logic:
    // if (!showSuggestions) setShowSuggestions(true);
    // else index = Math.min(prev + 1, length - 1)
    // So first ArrowDown shows/highlights first suggestion.
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // index 1: Pikachu
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onSelect).toHaveBeenCalledWith('Pikachu');
  });

  // IDS_PLAN 3b: reference pickers store ids, never typed text ('Leftovers' typed, 'leftovers' stored)
  it('idsOnly: typing only filters, Enter stores the matching id, unknown text stores nothing, clearing clears', async () => {
    const ids = ['leftovers', 'kings-rock', 'hb-x1'];
    render(<AutocompleteInput value="" idsOnly onSelect={onSelect} onChange={onChange} placeholder="Item" sourceList={ids} />);
    const input = screen.getByPlaceholderText('Item') as HTMLInputElement;
    await userEvent.type(input, 'Leftovers');
    expect(onChange).not.toHaveBeenCalled();
    // the filtered list offers Leftovers: Enter picks its id
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenLastCalledWith('leftovers');
    onSelect.mockClear();
    await userEvent.clear(input);
    expect(onSelect).toHaveBeenLastCalledWith('');
    onSelect.mockClear();
    await userEvent.type(input, 'Not An Item');
    await userEvent.keyboard('{Enter}');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('idsOnly shows an official id by its label', () => {
    render(<AutocompleteInput value="kings-rock" idsOnly onSelect={onSelect} placeholder="Item" sourceList={['kings-rock']} />);
    expect((screen.getByPlaceholderText('Item') as HTMLInputElement).value).toBe("Kings Rock");
  });
});
