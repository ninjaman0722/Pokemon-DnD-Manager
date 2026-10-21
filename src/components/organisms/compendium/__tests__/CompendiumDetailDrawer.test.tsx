import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CompendiumDetailDrawer } from '../CompendiumDetailDrawer';
import { fetchEvolutionTree } from '../../../../utils/pokeApi/evolution';

vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionTree: vi.fn() }));

describe('CompendiumDetailDrawer - Evolution Tree & Selection Navigation', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    selectedEntity: {
      id: '25',
      name: 'pikachu',
      typeCategory: 'pokemon',
      types: ['electric'],
      base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
      weight: 60,
      height: 4,
      habitats: ['Forest'],
      learnset: { level: [], tm: [], tutor: [] },
      tabletop_mechanics: { grid_movement: 30, catch_dc_base: 15 }
    },
    isLoading: false,
    onSelectPokemon: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state for evolution tree initially', async () => {
    vi.mocked(fetchEvolutionTree).mockReturnValue(new Promise(() => {})); // Never resolves
    render(<CompendiumDetailDrawer {...defaultProps} />);
    expect(screen.getByText('Loading evolution tree...')).toBeDefined();
  });

  it('renders a vertical evolution tree with standard nodes', async () => {
    const mockTree = [
      {
        id: '172',
        name: 'Pichu',
        rawName: 'pichu',
        sprite_url: 'pichu-sprite.png',
        evolves_to: [
          {
            id: '25',
            name: 'Pikachu',
            rawName: 'pikachu',
            sprite_url: 'pikachu-sprite.png',
            method: 'Friendship',
            methodType: 'happiness',
            evolves_to: [
              {
                id: '26',
                name: 'Raichu',
                rawName: 'raichu',
                sprite_url: 'raichu-sprite.png',
                method: 'Thunder Stone',
                methodType: 'item',
                evolves_to: []
              }
            ]
          }
        ]
      }
    ];

    vi.mocked(fetchEvolutionTree).mockResolvedValue(mockTree);
    render(<CompendiumDetailDrawer {...defaultProps} />);

    await waitFor(() => {
      expect(screen.getByText('Pichu')).toBeDefined();
      expect(screen.getAllByText('Pikachu').length).toBeGreaterThanOrEqual(2); // Header + Tree Node
      expect(screen.getByText('Raichu')).toBeDefined();
    });
  });

  it('navigates and selects target Pokemon when tree nodes are clicked', async () => {
    const onSelectPokemonMock = vi.fn();
    const mockTree = [
      {
        id: '172',
        name: 'Pichu',
        rawName: 'pichu',
        sprite_url: 'pichu-sprite.png',
        evolves_to: []
      }
    ];

    vi.mocked(fetchEvolutionTree).mockResolvedValue(mockTree);
    render(<CompendiumDetailDrawer {...defaultProps} onSelectPokemon={onSelectPokemonMock} />);

    await waitFor(() => {
      expect(screen.getByText('Pichu')).toBeDefined();
    });

    const pichuNode = screen.getByText('Pichu');
    fireEvent.click(pichuNode);

    expect(onSelectPokemonMock).toHaveBeenCalledWith('pichu');
  });

  it('renders Mega and Gigantamax form nodes with variant form borders and badges', async () => {
    const mockTree = [
      {
        id: '3',
        name: 'Venusaur',
        rawName: 'venusaur',
        sprite_url: 'venusaur-sprite.png',
        evolves_to: [
          {
            id: '10033',
            name: 'Venusaur Mega',
            rawName: 'venusaur-mega',
            sprite_url: 'venusaur-mega-sprite.png',
            method: 'Mega',
            methodType: 'form',
            evolves_to: []
          },
          {
            id: '10195',
            name: 'Venusaur Gmax',
            rawName: 'venusaur-gmax',
            sprite_url: 'venusaur-gmax-sprite.png',
            method: 'Gigantamax',
            methodType: 'form',
            evolves_to: []
          }
        ]
      }
    ];

    vi.mocked(fetchEvolutionTree).mockResolvedValue(mockTree);
    render(<CompendiumDetailDrawer {...defaultProps} />);

    await waitFor(() => {
      // It's displayed with dashes replaced by spaces
      expect(screen.getByText('Venusaur Mega')).toBeDefined();
      expect(screen.getByText('Venusaur Gmax')).toBeDefined();
    });

    // Check for form styling indicators
    const variantBadges = screen.getAllByText('Variant form');
    expect(variantBadges.length).toBe(2);
  });
});
