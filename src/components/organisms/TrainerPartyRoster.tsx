import { ArrowDownToLine, Edit3, Plus } from 'lucide-react';
import type React from 'react';
import { pokemonName } from '../../utils/slug';
import type { PokemonInstance, Trainer } from '../../schema';
import { useDragStore, type SlotDestination } from '../../store/zustand/useDragStore';
import { Button } from '../atoms/Button';
import { EmptyTile, PokemonTile } from '../molecules/PokemonTile';
import { Typography } from '../atoms/Typography';

interface TrainerPartyRosterProps {
	trainer: Trainer;
	trainerParty: PokemonInstance[];
	/** Pick up / drop a Pokémon (usePokemonSlotMove). Drag and drop and tap-to-place both go through it. */
	onSlotClick: (destination: SlotDestination) => void;
	onHoverPokemon?: (pokemonId: string | null) => void;
	/** Tapping a tile selects it for the detail panel. Without this, a tap picks the Pokémon up. */
	onSelectPokemon?: (pokemonId: string) => void;
	selectedPokemonId?: string | null;
	onEditPokemon?: (pokemonId: string) => void;
	onMoveToPc?: (pokemonId: string) => void;
	onAddPokemonClick?: () => void;
	isPlayerView?: boolean;
}

// A transparent drag image: the held sprite (DragOverlay) follows the pointer instead of the browser's ghost.
const blankDragImage = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' }) : null;

/**
 * The party as six big slots, like the games' party screen (mock C): drag a tile onto another to swap or
 * reorder, or use Move in the summary and tap a slot (touch). Edit and To PC are always visible on each tile.
 */
export const TrainerPartyRoster: React.FC<TrainerPartyRosterProps> = ({
	trainer,
	trainerParty,
	onSlotClick,
	onHoverPokemon,
	onSelectPokemon,
	selectedPokemonId,
	onEditPokemon,
	onMoveToPc,
	onAddPokemonClick,
	isPlayerView = false,
}) => {
	const heldPokemon = useDragStore((state) => state.heldPokemon);
	const setHeldPokemon = useDragStore((state) => state.setHeldPokemon);
	// Keep each Pokémon's real active_party index: that is the slot usePokemonSlotMove moves.
	const party = (trainer.active_party || [])
		.map((id, index) => ({ index, pokemon: id ? trainerParty.find((p) => p.id === id) : undefined }))
		.filter((e): e is { index: number; pokemon: PokemonInstance } => !!e.pokemon);
	const free = 6 - party.length;
	const firstFree = Math.max(0, Array.from({ length: 6 }).findIndex((_, i) => !trainer.active_party?.[i]));
	const canDrag = !isPlayerView;

	const dropProps = (destination: SlotDestination) => (canDrag ? {
		onDragOver: (e: React.DragEvent) => { if (heldPokemon) e.preventDefault(); },
		onDrop: (e: React.DragEvent) => { e.preventDefault(); onSlotClick(destination); },
	} : {});

	return (
		<div>
			{!isPlayerView && (
				<div className="flex items-center justify-between gap-2 mb-3">
					<div className="flex items-baseline gap-2">
						<Typography component="h3" className="text-section text-[var(--text-core)]">Party</Typography>
						<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{party.length} of 6</Typography>
					</div>
					<Typography component="span" className="text-meta text-[var(--text-subtle)] max-sm:hidden">
						{heldPokemon ? 'Tap a slot to place it' : 'Drag a Pokémon to reorder'}
					</Typography>
				</div>
			)}

			<div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:auto-rows-fr">
				{party.map(({ pokemon, index }) => {
					const destination = { type: 'ROSTER' as const, index };
					const isHeld = heldPokemon?.pokemonId === pokemon.id;
					return (
						<PokemonTile
							key={pokemon.id}
							pokemon={pokemon}
							selected={selectedPokemonId === pokemon.id}
							held={isHeld}
							data-slot-index={index}
							draggable={canDrag}
							onDragStart={canDrag ? (e) => {
								if (blankDragImage) e.dataTransfer.setDragImage(blankDragImage, 0, 0);
								e.dataTransfer.effectAllowed = 'move';
								if (!heldPokemon) onSlotClick(destination);
							} : undefined}
							onDragEnd={canDrag ? () => setHeldPokemon(null) : undefined}
							{...dropProps(destination)}
							onClick={(e) => {
								e.stopPropagation();
								if (heldPokemon || !onSelectPokemon) onSlotClick(destination);
								else onSelectPokemon(pokemon.id);
							}}
							onMouseEnter={onHoverPokemon ? () => onHoverPokemon(pokemon.id) : undefined}
							onMouseLeave={onHoverPokemon ? () => onHoverPokemon(null) : undefined}
							actions={isPlayerView ? (onEditPokemon && (
								<Button variant="primary" size="sm" fullWidth onClick={() => onEditPokemon(pokemon.id)}>
									View Advanced Summary
								</Button>
							)) : (onEditPokemon || onMoveToPc) && (
								<>
									{onEditPokemon && (
										<Button variant="action" size="sm" className="flex-1 px-2" onClick={() => onEditPokemon(pokemon.id)}>
											<Edit3 size={14} /> Edit
										</Button>
									)}
									{onMoveToPc && (
										<Button variant="action" size="sm" className="flex-1 px-2" aria-label={`Move ${pokemonName(pokemon)} to PC`} onClick={() => onMoveToPc(pokemon.id)}>
											<ArrowDownToLine size={14} /> PC
										</Button>
									)}
								</>
							)}
						/>
					);
				})}

				{free > 0 && (heldPokemon || !isPlayerView) && (
					<EmptyTile
						className="max-sm:col-span-2 max-sm:min-h-16"
						highlight={!!heldPokemon}
						{...dropProps({ type: 'ROSTER', index: firstFree })}
						onClick={(e) => {
							e.stopPropagation();
							if (heldPokemon) onSlotClick({ type: 'ROSTER', index: firstFree });
							else onAddPokemonClick?.();
						}}
						onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } }}
						label={heldPokemon ? 'Drop here' : (
							<>
								<Typography component="span" className="flex items-center gap-1 text-body text-[var(--text-core)]"><Plus size={16} /> Add Pokémon</Typography>
								<Typography component="span" className="tabular-nums">{free} {free === 1 ? 'slot' : 'slots'} free</Typography>
							</>
						)}
					/>
				)}
			</div>
		</div>
	);
};
