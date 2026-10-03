'use client';

import { Edit3, Trash2 } from 'lucide-react';
import type React from 'react';
import type { PokemonInstance, Trainer } from '../../schema';
import { useDragStore } from '../../store/zustand/useDragStore';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { ProgressBar } from '../atoms/ProgressBar';
import { Sprite } from '../atoms/PokemonSprite';
import { ItemSprite } from '../atoms/ItemSprite';
import { Typography } from '../atoms/Typography';
import { STATUS_COLORS } from '../../utils/constants';

interface TrainerPartyRosterProps {
	trainer: Trainer;
	trainerParty: PokemonInstance[];
	onSlotClick: (destination: {
		type: 'ROSTER' | 'BOX';
		index: number;
		boxId?: string;
	}) => void;
	onHoverPokemon: (pokemonId: string | null) => void;
	onEditPokemon?: (pokemonId: string) => void;
	onRemovePokemon?: (e: React.MouseEvent, pokemonId: string) => void;
	onAddPokemonClick?: () => void;
	isPlayerView?: boolean;
}

export const TrainerPartyRoster: React.FC<TrainerPartyRosterProps> = ({
	trainer,
	trainerParty,
	onSlotClick,
	onHoverPokemon,
	onEditPokemon,
	onRemovePokemon,
	onAddPokemonClick,
	isPlayerView = false,
}) => {
	const heldPokemon = useDragStore((state) => state.heldPokemon);

	return (
		<div>
			{!isPlayerView && (
				<div className="flex justify-between items-center mb-4">
					<Typography variant="h3">Party (6 Max)</Typography>
					{onAddPokemonClick && (
						<Button
							variant="action"
							size="sm"
							onClick={onAddPokemonClick}
							disabled={trainerParty.length >= 6}
						>
							+ Add Pokémon
						</Button>
					)}
				</div>
			)}

			<div
				className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4"
			>
				{Array.from({ length: 6 }).map((_, index) => {
					const pokemonId = trainer.active_party?.[index];
					const pokemon = pokemonId
						? trainerParty.find((p) => p.id === pokemonId)
						: undefined;
					const destination = { type: 'ROSTER' as const, index };
					const isHeld =
						heldPokemon?.pokemonId === pokemon?.id && pokemon !== undefined;
					const isTarget = heldPokemon && !pokemon;

					if (pokemon) {
						return (
							<Card key={pokemon.id}
								variant="surface"
								padding="md"
								onClick={() => onSlotClick(destination)}
								onMouseEnter={() => onHoverPokemon(pokemon.id)}
								onMouseLeave={() => onHoverPokemon(null)}
								className={`relative group hover:border-[var(--color-primary)]/50 transition-colors cursor-pointer shadow-lg overflow-hidden
                  ${isHeld ? 'opacity-30 ring-4 ring-yellow-400 border-yellow-400 scale-95' : ''}
                `} elevation={1}>
								{/* Sleek Sliding Action Bar (DM View Only) */}
								{!isPlayerView && (
									<div className="absolute inset-x-0 bottom-0 bg-[var(--bg-panel)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] p-2.5 flex gap-2 justify-center items-center z-30 translate-y-full group-hover:translate-y-0 group-focus-within:translate-y-0 focus-within:translate-y-0 transition-all duration-300 ease-out">
										{onEditPokemon && (
											<Button
												variant="action"
												size="sm"
												onClick={(e) => {
													e.stopPropagation();
													onEditPokemon(pokemon.id);
												}}
												className="flex-1 flex items-center justify-center gap-1.5 text-xs font-bold"
											>
												<Edit3 size={13} /> Edit
											</Button>
										)}
										{onRemovePokemon && (
											<Button
												variant="danger"
												size="sm"
												onClick={(e) => {
													e.stopPropagation();
													onRemovePokemon(e, pokemon.id);
												}}
												className="flex-1 flex items-center justify-center gap-1.5 text-xs font-bold"
											>
												<Trash2 size={13} /> Remove
											</Button>
										)}
									</div>
								)}

								{/* Full-width Name Header */}
								<div className="border-b border-[var(--border-subtle)] pb-2 mb-3">
									<Typography
										variant="h4"
										className="capitalize flex items-center gap-1 truncate w-full"
									>
										{pokemon.is_shiny && (
											<strong className="text-yellow-400 text-xs select-none">✨</strong>
										)}
										<strong className="truncate">{pokemon.nickname || pokemon.name}</strong>
										{pokemon.gender === 'Male' && (
											<strong className="text-[var(--color-gender-male)] text-xs shrink-0 select-none">♂</strong>
										)}
										{pokemon.gender === 'Female' && (
											<strong className="text-[var(--color-gender-female)] text-xs shrink-0 select-none">♀</strong>
										)}
									</Typography>
								</div>

								{/* Row under Name Header: Left features, Right Sprite */}
								<div className="flex justify-between items-center mb-3 gap-2">
									<div className="flex-1 min-w-0">
										<Typography variant="caption" className="font-mono block">
											Lv. {pokemon.level}
										</Typography>
										{pokemon.held_item_id && (
											<div className="text-[10px] text-[var(--text-core)] opacity-70 mt-1.5 flex items-center gap-1 truncate">
												<ItemSprite
													id={pokemon.held_item_id}
													name="held item"
													size="sm"
												/>
												<Typography component="span" className="truncate capitalize">{pokemon.held_item_id.replace(/-/g, ' ')}</Typography>
											</div>
										)}
									</div>
									<div className="relative shrink-0">
										<div className="absolute -bottom-1 -right-1 bg-[var(--bg-panel)]/80 p-0.5 rounded-full border border-[var(--border-subtle)] z-10 select-none">
											<img src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${pokemon.pokeball || 'poke-ball'}.png`} alt="pokeball" className="w-4 h-4 rendering-pixelated" title={(pokemon.pokeball || 'poke-ball').replace('-', ' ')} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
										</div>
										<Sprite
											url={pokemon.sprite_url}
											name={pokemon.name}
											isShiny={pokemon.is_shiny}
											gender={pokemon.gender as any}
											isFainted={pokemon.current_hp === 0}
											sprites={pokemon.sprites}
											size="md"
											className="group-hover:scale-110"
										/>
									</div>
								</div>

								<div className="flex gap-1 mb-3 flex-wrap">
									{pokemon.status_conditions?.length > 0 &&
										pokemon.status_conditions[0].type !== 'None' && (
											<Badge
												variant="status"
												color={STATUS_COLORS[pokemon.status_conditions[0].type.toLowerCase()]}
											>
												{pokemon.status_conditions[0].type}
											</Badge>
										)}
								</div>

								<div className="space-y-1">
									<div className="flex justify-between text-xs font-mono">
										<Typography variant="caption" color="subtle">
											HP
										</Typography>
										<Typography component="span" className={
											pokemon.current_hp < pokemon.max_hp / 2
												? 'text-[var(--color-hp-med)]'
												: 'text-[var(--color-hp-high)]'
										}>
											{pokemon.current_hp} / {pokemon.max_hp}
										</Typography>
									</div>
									<ProgressBar
										current={pokemon.current_hp}
										max={pokemon.max_hp}
									/>
								</div>

								{isPlayerView && onEditPokemon && (
									<div className="mt-4">
										<Button
											variant="primary"
											fullWidth
											onClick={(e) => {
												e.stopPropagation();
												onEditPokemon(pokemon.id);
											}}
										>
											View Advanced Summary
										</Button>
									</div>
								)}
							</Card>
						);
					}

					return (
						<Card key={`empty-${index}`}
							variant="ghost"
							onClick={() =>
								heldPokemon ? onSlotClick(destination) : onAddPokemonClick?.()
							}
							className={`border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/20 hover:bg-[var(--bg-raised)]/60 text-[var(--text-subtle)]/70 hover:text-[var(--text-subtle)] flex flex-col items-center justify-center min-h-[6.25rem] md:min-h-[10rem] cursor-pointer transition-all duration-200
                ${isTarget ? 'ring-2 ring-[var(--color-primary)]/40 border-[var(--color-primary)]/60 bg-[var(--bg-panel)]/40' : ''}
              `} elevation={1}>
							<Typography variant="h2" className="mb-2">
								{heldPokemon ? '↓' : '+'}
							</Typography>
							<Typography variant="label">
								{heldPokemon ? 'Drop Here' : 'Empty Slot'}
							</Typography>
						</Card>
					);
				})}
			</div>
		</div>
	);
};
