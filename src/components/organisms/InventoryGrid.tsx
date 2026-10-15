'use client';

import { Loader2, Plus, Search } from 'lucide-react';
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

interface InventoryGridProps {
	trainer: Trainer;
	partyPokemon: PokemonInstance[];
	onUpdateInventory: (inventory: Record<string, InventoryItem>) => void;
	onUseItem: (pokemonId: string, itemKey: string, item: InventoryItem) => void;
	onGiveItem: (pokemonId: string, itemKey: string, item: InventoryItem) => void;
	onHoverItem?: (item: InventoryItem | null) => void;
	isPlayerView?: boolean;
}

export const InventoryGrid: React.FC<InventoryGridProps> = ({
	trainer,
	partyPokemon,
	onUpdateInventory,
	onUseItem,
	onGiveItem,
	onHoverItem,
	isPlayerView = false,
}) => {
	const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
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
	const modalTitle = usingItemKey ? `Select Target for ${inventory[usingItemKey]?.name}` : '';

	return (
		<Card padding="none" className="flex flex-col h-full overflow-hidden" elevation={1}>
			{/* Pocket Navigation */}
			<div className="flex space-x-1 p-2 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] overflow-x-auto custom-scrollbar">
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
							className={`flex-shrink-0 flex items-center justify-center gap-2 rounded-lg px-3 py-2 min-h-11 min-w-11 text-sm font-bold transition-all duration-200 
                ${activePocket === pocket ? 'bg-[var(--color-primary)] text-[var(--bg-surface)] shadow-md' : 'text-[var(--text-core)] opacity-70 hover:opacity-100 hover:bg-[var(--bg-panel)]'}`}
						>
							{pocket !== 'Search' ? (
								<img src={icon}
									alt={pocket}
									className="w-5 h-5 rendering-pixelated transition-all"
									style={activePocket === pocket ? undefined : { filter: 'var(--pocket-icon-filter, none)' }}
									title={pocket} onError={(e) => { e.currentTarget.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/poke-ball.png'; }} />
							) : (
								<Typography component="span" title="Search All Items">
									<Search size={18} />
								</Typography>
							)}
							{(activePocket === pocket || pocket === 'Search') && (
								<Typography component="span" className="capitalize">{pocket}</Typography>
							)}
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
						className="text-sm"
					/>
				</div>
				<Select
					value={sortBy}
					onChange={(e) => setSortBy(e.target.value as any)}
					className="text-sm w-auto"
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
					<div className="h-full flex flex-col items-center justify-center opacity-50 italic space-y-4">
						<Typography component="span" className="text-[clamp(2rem,6vw,3rem)]">🎒</Typography>
						<Typography variant="body">This pocket is empty.</Typography>
					</div>
				) : (
					<div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
						{inventoryItems.map((item) => (
							<ItemCard
								key={item.id}
								item={item}
								isExpanded={expandedItemId === item.id}
								onToggleExpand={() => setExpandedItemId(prev => prev === item.id ? null : item.id)}
								onUse={() => handleActionClick(item.id, 'USE')}
								onGive={() => handleActionClick(item.id, 'GIVE')}
								onQuantityChange={(newQty) => handleQuantityChange(item.id, newQty)}
								onMouseEnter={() => onHoverItem?.(item)}
								onMouseLeave={() => onHoverItem?.(null)}
							/>
						))}
					</div>
				)}
			</div>

			{/* Add Item Panel (DM Only) */}
			{!isPlayerView && (
				<div className="p-4 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]">
					{error && (
						<Typography variant="caption" color="danger" className="mb-2 block">
							{error}
						</Typography>
					)}
					<div className="relative">
						<div className="flex gap-2">
							<div className="relative flex-grow">
								<Search
									size={18}
									className="absolute left-3 top-1/2 transform -translate-y-1/2 opacity-50"
								/>
								<Input
									type="text"
									value={searchTerm}
									onChange={(e) => setSearchTerm(e.target.value)}
									placeholder="Search database to add item..."
									className="pl-10 pr-4"
									disabled={isFetchingList || isAdding}
								/>
								{isFetchingList && (
									<Loader2
										size={16}
										className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[var(--color-primary)] animate-spin"
									/>
								)}
							</div>
							<div className="relative w-24 shrink-0 flex items-center bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-lg px-2">
								<Typography component="span" className="opacity-50 text-sm font-bold mr-1">x</Typography>
								<NumberInput
									min={1}
									value={quantityToAdd}
									onChange={(newVal) => setQuantityToAdd(newVal || 1)}
									className="w-full bg-transparent border-none p-0 focus:ring-0 text-[var(--text-core)] font-mono text-center"
								/>
							</div>
						</div>

						{searchTerm.length > 0 && (
							<div className="absolute bottom-full mb-2 left-0 w-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] rounded-xl overflow-hidden shadow-2xl z-50 max-h-60 overflow-y-auto custom-scrollbar">
								{filteredSearchList.length === 0 ? (
									<div className="p-4 text-center opacity-50 text-sm"><Typography>No items found.</Typography></div>
								) : (
									filteredSearchList.map((name) => (
										<div
											key={name}
											className="flex justify-between items-center p-3 border-b border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] transition-colors group cursor-pointer"
											onClick={() => handleAddItem(name)}
										>
											<Typography
												variant="body"
												className="capitalize font-medium"
											>
												{name.replace(/-/g, ' ')}
											</Typography>
											<Button
												variant="action"
												size="sm"
												disabled={isAdding}
												className="opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100"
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
				onClose={resetAction}
				title={modalTitle}
				maxWidth="md"
			>
				{evaluatingTm ? (
					<div className="p-12 flex flex-col items-center justify-center text-[var(--color-primary)]">
						<Loader2 size={48} className="animate-spin mb-4" />
						<Typography variant="label">
							Evaluating Compatibility...
						</Typography>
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
									className={`w-full rounded-xl p-3 flex items-center gap-3 transition-colors text-left border ${activeAction === 'USE' && !canLearn
										? 'bg-[var(--bg-surface)] border-[var(--border-subtle)] opacity-50 cursor-not-allowed'
										: 'bg-[var(--bg-panel)] border-[var(--border-subtle)] hover:border-[var(--color-primary)]'
										}`}
								>
									<Sprite
										url={p.sprite_url}
										name={p.name}
										isShiny={p.is_shiny}
										gender={p.gender as any}
										isFainted={p.current_hp === 0}
										sprites={p.sprites}
										size="md"
									/>
									<div>
										<Typography variant="h4" className="capitalize">
											{p.nickname || p.name}
										</Typography>
										<Typography
											variant="caption"
											className="font-mono block"
										>
											Lv. {p.level} • {p.current_hp}/{p.max_hp} HP
										</Typography>
									</div>
									{activeAction === 'USE' && isTm && (
										<div className="ml-auto">
											{canLearn ? (
												<Typography variant="label" color="success">
													Able
												</Typography>
											) : (
												<Typography variant="label" color="danger">
													Unable
												</Typography>
											)}
										</div>
									)}
								</button>
							);
						})}
						{partyPokemon.length === 0 && (
							<Typography
								variant="body"
								color="subtle"
								className="text-center py-4 block"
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