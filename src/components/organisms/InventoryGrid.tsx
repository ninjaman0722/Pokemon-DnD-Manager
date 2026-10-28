'use client';

import { Tag } from '../atoms/Tag';
import { displayName } from '../../utils/slug';
import { Backpack, Loader2, Plus, Search } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import type { InventoryItem, PokemonInstance, Trainer } from '../../schema';
import { POCKET_ICONS } from '../../constants/inventory';
import { useInventory } from '../../hooks/useInventory';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { ItemCard } from '../molecules/ItemCard';
import { NumberInput } from '../atoms/NumberInput';
import { Input } from '../atoms/Input';
import { Select } from '../atoms/Select';
import { Modal } from '../atoms/Modal';
import { Sprite } from '../atoms/PokemonSprite';
import { bagItemPicksMove } from '../../engine/bagItems';

/** Items used on one of the Pokémon's moves: PP restorers that ask (Ether) and PP Up / PP Max (utils/ppUps.ts). */
const picksMove = (itemKey: string | null) => !!itemKey && (bagItemPicksMove(itemKey) || itemKey === 'pp-up' || itemKey === 'pp-max');

interface InventoryGridProps {
	trainer: Trainer;
	partyPokemon: PokemonInstance[];
	onUpdateInventory: (inventory: Record<string, InventoryItem>) => void;
	onUseItem: (pokemonId: string, itemKey: string, item: InventoryItem, move?: string) => void;
	onGiveItem: (pokemonId: string, itemKey: string, item: InventoryItem) => void;
	onHoverItem?: (item: InventoryItem | null) => void;
	isPlayerView?: boolean;
	/** Show the add-item search (default: the DM only). A player gets it in Open mode. */
	canAddItems?: boolean;
	/** View only (DM-only bags): no quantity edits, no use or give. */
	readOnly?: boolean;
	/** false = quantities show read-only (a Shop-mode player changes the bag by buying, selling and using). */
	canEditQuantity?: boolean;
}

export const InventoryGrid: React.FC<InventoryGridProps> = ({
	trainer,
	partyPokemon,
	onUpdateInventory,
	onUseItem,
	onGiveItem,
	onHoverItem,
	isPlayerView = false,
	canAddItems,
	readOnly = false,
	canEditQuantity = true,
}) => {
	const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
	// The Pokémon picked for an item that then asks for one of its moves
	const [moveFor, setMoveFor] = useState<PokemonInstance | null>(null);
	const {
		pockets,
		activePocket,
		setActivePocket,
		tabSearchTerm,
		setTabSearchTerm,
		sortBy,
		setSortBy,
		searchTerm,
		setSearchTerm,
		quantityToAdd,
		setQuantityToAdd,
		isAdding,
		isFetchingList,
		error,
		usingItemKey,
		activeAction,
		evaluatingTm,
		tmCompatibility,
		inventory,
		inventoryItems,
		filteredSearchList,
		handleAddItem,
		handleActionClick,
		handleQuantityChange,
		resetAction
	} = useInventory(trainer, partyPokemon, onUpdateInventory);
	useEffect(() => {
		setExpandedItemId(null);
	}, [activePocket, tabSearchTerm]);
	const modalTitle = usingItemKey ? `Use ${displayName(inventory[usingItemKey]?.name || '')} on${moveFor ? ` ${displayName(moveFor.nickname || moveFor.name)}'s` : ''}…` : '';
	const closeTarget = () => { setMoveFor(null); resetAction(); };

	return (
		<Card padding="none" className="flex flex-col h-full overflow-hidden">
			{/* Pocket Navigation */}
			<div role="group" aria-label="Bag pockets" className="flex gap-1 p-3 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] overflow-x-auto scrollbar-none">
				{pockets.map((pocket) => {
					// Fallback to IconOther if the mapped icon doesn't exist for the dynamically fetched pocket
					const mappedName = pocket === 'machines' ? 'TMs' :
						pocket === 'medicine' ? 'Medicines' :
							pocket === 'berries' ? 'Berries' :
								pocket === 'pokeballs' ? 'Pokéballs' : pocket;

					const icon = POCKET_ICONS[mappedName] || POCKET_ICONS['Other'];

					return (
						<button
							key={pocket}
							onClick={() => {
								setActivePocket(pocket);
								setTabSearchTerm('');
							}}
							aria-label={pocket === 'Search' ? 'Search all items' : String(pocket)}
							aria-pressed={activePocket === pocket}
							className={`flex-shrink-0 flex items-center justify-center gap-2 rounded-control border px-3 min-h-11 min-w-11 text-body font-semibold transition-colors cursor-pointer ${activePocket === pocket ? 'bg-[var(--bg-raised)] border-[var(--color-primary)] text-[var(--text-core)]' : 'border-transparent text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-panel)]'}`}
						>
							{pocket !== 'Search' ? (
								<img src={icon}
									alt=""
									className="w-5 h-5 rendering-pixelated"
									style={activePocket === pocket ? undefined : { filter: 'var(--pocket-icon-filter, none)' }}
									title={pocket} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
							) : (
								<Search size={18} aria-hidden="true" />
							)}
							<Typography component="span" className="capitalize whitespace-nowrap">{pocket}</Typography>
						</button>
					);
				})}
			</div>

			{/* Tab Filter & Sort Bar */}
			<div className="p-3 bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] flex gap-2 items-center">
				<div className="relative flex-grow">
					<Input
						startIcon={<Search size={16} />}
						type="text"
						value={tabSearchTerm}
						onChange={(e) => setTabSearchTerm(e.target.value)}
						placeholder={
							activePocket === 'Search'
								? 'Search all items in bag...'
								: `Filter ${activePocket}...`
						}
					/>
				</div>
				<Select
					value={sortBy}
					onChange={(e) => setSortBy(e.target.value as any)}
					className="w-auto"
					aria-label="Sort items"
				>
					<option value="name-asc">A-Z</option>
					<option value="name-desc">Z-A</option>
					<option value="qty-desc">Qty: High to Low</option>
					<option value="qty-asc">Qty: Low to High</option>
				</Select>
			</div>

			{/* Item List */}
			<div className="flex-grow p-4 overflow-y-auto custom-scrollbar">
				{inventoryItems.length === 0 ? (
					<div className="h-full flex flex-col items-center justify-center gap-2 py-8">
						<Backpack size={24} className="text-[var(--text-subtle)]" />
						<Typography component="p" className="text-body text-[var(--text-subtle)]">This pocket is empty.</Typography>
					</div>
				) : (
					<div className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-2">
						{inventoryItems.map((item) => (
							<ItemCard
								key={item.id}
								item={item}
								isExpanded={expandedItemId === item.id}
								onToggleExpand={() => setExpandedItemId(prev => prev === item.id ? null : item.id)}
								onUse={readOnly ? undefined : () => handleActionClick(item.id, 'USE')}
								onGive={readOnly ? undefined : () => handleActionClick(item.id, 'GIVE')}
								onQuantityChange={readOnly || !canEditQuantity ? undefined : (newQty) => handleQuantityChange(item.id, newQty)}
								onMouseEnter={() => onHoverItem?.(item)}
								onMouseLeave={() => onHoverItem?.(null)}
							/>
						))}
					</div>
				)}
			</div>

			{/* Add Item Panel (DM Only) */}
			{!readOnly && (canAddItems ?? !isPlayerView) && (
				<div className="p-4 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]">
					{error && (
						<Typography component="p" role="alert" className="mb-2 text-meta text-[var(--color-danger)]">
							{error}
						</Typography>
					)}
					<div className="relative">
						<div className="flex gap-2">
							<div className="relative flex-grow">
								<Input
									type="text"
									value={searchTerm}
									onChange={(e) => setSearchTerm(e.target.value)}
									placeholder="Search database to add item..."
									startIcon={<Search size={18} />}
									disabled={isFetchingList || isAdding}
								/>
								{isFetchingList && (
									<Loader2
										size={16}
										className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[var(--color-primary)] animate-spin"
									/>
								)}
							</div>
							<div className="w-24 shrink-0">
								<NumberInput
									min={1}
									value={quantityToAdd}
									onChange={(newVal) => setQuantityToAdd(newVal || 1)}
									className="tabular-nums text-center"
									aria-label="Quantity to add"
								/>
							</div>
						</div>

						{searchTerm.length > 0 && (
							<div className="absolute bottom-full mb-2 left-0 w-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-card overflow-hidden shadow-pop z-50 max-h-60 overflow-y-auto custom-scrollbar">
								{filteredSearchList.length === 0 ? (
									<Typography component="p" className="p-4 text-body text-[var(--text-subtle)]">No items found.</Typography>
								) : (
									filteredSearchList.map((name) => (
										<div
											key={name}
											className="flex justify-between items-center gap-2 min-h-11 px-3 py-1 border-b border-[var(--border-subtle)] last:border-b-0 hover:bg-[var(--bg-raised)] transition-colors cursor-pointer"
											onClick={() => handleAddItem(name)}
										>
											<Typography
												component="span"
												className="capitalize text-body text-[var(--text-core)]"
											>
												{name.replace(/-/g, ' ')}
											</Typography>
											<Button
												variant="action"
												size="sm"
												disabled={isAdding}
											>
												{isAdding ? (
													<Loader2 size={16} className="animate-spin" />
												) : (
													<Plus size={16} />
												)}
												Add
											</Button>
										</div>
									))
								)}
							</div>
						)}
					</div>
				</div>
			)}

			{/* Target Selection Modal */}
			<Modal
				isOpen={!!usingItemKey && !!activeAction}
				onClose={closeTarget}
				title={modalTitle}
				maxWidth="md"
			>
				{evaluatingTm ? (
					<div className="p-12 flex flex-col items-center justify-center text-[var(--color-primary)]">
						<Loader2 size={24} className="animate-spin mb-2" />
						<Typography component="p" className="text-body text-[var(--text-subtle)]">
							Checking which Pokémon can learn it...
						</Typography>
					</div>
				) : moveFor && usingItemKey ? (
					<div className="space-y-2">
						{(moveFor.moveset || []).filter((m): m is string => !!m).map((m) => {
							const slot = (moveFor as any).moves_details?.[m];
							return (
								<Button key={m} variant="action" fullWidth className="!justify-between"
									onClick={() => { onUseItem(moveFor.id, usingItemKey, inventory[usingItemKey], m); closeTarget(); }}>
									<Typography component="span" className="text-body text-[var(--text-core)]">{displayName(m)}</Typography>
									{slot && Number(slot.max_pp) > 0 && (
										<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{slot.pp ?? slot.max_pp}/{slot.max_pp} PP</Typography>
									)}
								</Button>
							);
						})}
					</div>
				) : (
					<div className="space-y-2">
						{partyPokemon.map((p) => {
							const isTm = ['tm', 'tr', 'hm', 'machines'].includes(
								usingItemKey ? inventory[usingItemKey]?.category : '',
							);
							const canLearn = !isTm || tmCompatibility[p.id];

							return (
								<button
									key={p.id}
									disabled={activeAction === 'USE' && !canLearn}
									onClick={() => {
										if (activeAction === 'USE' && picksMove(usingItemKey)) { setMoveFor(p); return; }
										if (usingItemKey) {
											if (activeAction === 'USE') {
												onUseItem(
													p.id,
													usingItemKey,
													inventory[usingItemKey],
												);
											} else {
												onGiveItem(
													p.id,
													usingItemKey,
													inventory[usingItemKey],
												);
											}
										}
										resetAction();
									}}
									className={`w-full rounded-control p-2 flex items-center gap-3 transition-colors text-left border ${activeAction === 'USE' && !canLearn
										? 'bg-[var(--bg-surface)] border-[var(--border-subtle)] opacity-40 cursor-not-allowed'
										: 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] hover:border-[var(--color-primary)] cursor-pointer'
										}`}
								>
									<Sprite
										url={p.sprite_url}
										name={p.name}
										isShiny={p.is_shiny}
										gender={p.gender as any}
										isFainted={p.current_hp === 0}
										sprites={p.sprites}
										slot="icon"
									/>
									<div>
										<Typography component="span" className="block capitalize text-body font-semibold text-[var(--text-core)]">
											{p.nickname || p.name}
										</Typography>
										<Typography component="span" className="block text-meta tabular-nums text-[var(--text-subtle)]">
											Lv {p.level} · {p.current_hp}/{p.max_hp} HP
										</Typography>
									</div>
									{activeAction === 'USE' && isTm && (
										<div className="ml-auto">
											{canLearn ? (
												<Tag>Able</Tag>
											) : (
												<Tag className="text-[var(--text-subtle)]">Unable</Tag>
											)}
										</div>
									)}
								</button>
							);
						})}
						{partyPokemon.length === 0 && (
							<Typography
								component="p"
								className="py-4 text-body text-[var(--text-subtle)]"
							>
								No Pokémon in party.
							</Typography>
						)}
					</div>
				)}
			</Modal>
		</Card>
	);
};