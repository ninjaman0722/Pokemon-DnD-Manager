import { ChevronDown, ChevronRight, List, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type { PokemonInstance, Trainer, TrainerCategory } from '../../schema';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { Typography } from '../atoms/Typography';

interface TrainerListSidebarProps {
	categories: TrainerCategory[];
	trainers: Trainer[];
	/** Every Pokémon in the campaign, for the party-health dots. */
	pokemon?: PokemonInstance[];
	loading: boolean;
	selectedTrainerId: string | null;
	setSelectedTrainerId: (id: string | null) => void;
	expandedCategories: Record<string, boolean>;
	toggleCategory: (id: string) => void;
	handleDeleteCategory: (id: string, name: string) => void;
	handleDeleteTrainer: (e: React.MouseEvent, id: string, name: string) => void;
	handleNewTrainer: (categoryId: string) => void;
	handleNewCategory: () => void;
}

/** The roster group for trainers whose category doesn't exist (not a stored category id). */
export const UNCATEGORISED_ID = '__uncategorised';

/** One dot per party slot, coloured by that Pokémon's HP (mock B). Empty slots are hollow. */
export const PartyDots: React.FC<{ trainer: Trainer; byId: Map<string, PokemonInstance> }> = ({ trainer, byId }) => {
	const party = (trainer.active_party || []).filter(Boolean) as string[];
	const label = `${party.length} of 6 in party`;
	return (
		<div className="flex items-center gap-1 shrink-0" role="img" aria-label={label} title={label}>
			{Array.from({ length: 6 }).map((_, i) => {
				const p = party[i] ? byId.get(party[i]) : undefined;
				let fill = 'border border-[var(--text-subtle)]';
				if (party[i]) {
					const pct = p && p.max_hp > 0 ? p.current_hp / p.max_hp : 1;
					fill = pct <= 0 ? 'bg-[var(--color-status-fnt)]' : pct <= 0.2 ? 'bg-[var(--color-hp-low)]' : pct <= 0.5 ? 'bg-[var(--color-hp-med)]' : 'bg-[var(--color-hp-high)]';
				}
				return <div key={i} className={`size-1.5 rounded-full ${fill}`} />;
			})}
		</div>
	);
};

/**
 * The roster column (mock B): search, trainers grouped by category with party-health dots, add trainer per
 * category and New Category. On phones it collapses to a scrolling strip of trainer chips plus a button that
 * opens the full list.
 */
export const TrainerListSidebar: React.FC<TrainerListSidebarProps> = ({
	categories,
	trainers,
	pokemon = [],
	loading,
	selectedTrainerId,
	setSelectedTrainerId,
	expandedCategories,
	toggleCategory,
	handleDeleteCategory,
	handleDeleteTrainer,
	handleNewTrainer,
	handleNewCategory,
}) => {
	const [query, setQuery] = useState('');
	const [listOpen, setListOpen] = useState(false);
	const byId = new Map(pokemon.map((p) => [p.id, p]));
	const q = query.trim().toLowerCase();
	const matches = (t: Trainer) => !q || t.name.toLowerCase().includes(q);
	const isExpanded = (categoryId: string) => q !== '' || expandedCategories[categoryId] !== false;
	// A trainer whose category doesn't exist (deleted, or written straight into Firestore) is listed under
	// 'Uncategorised' instead of vanishing; that group has no Add Trainer or delete, since it isn't a stored category.
	const known = new Set(categories.map((c) => c.id));
	const orphans = trainers.filter((t) => !known.has(t.categoryId));
	const groups: { category: TrainerCategory; stored: boolean; members: Trainer[] }[] = [
		...categories.map((category) => ({ category, stored: true, members: trainers.filter((t) => t.categoryId === category.id) })),
		...(orphans.length ? [{ category: { id: UNCATEGORISED_ID, name: 'Uncategorised', isDefault: true, order: Infinity } as TrainerCategory, stored: false, members: orphans }] : []),
	];

	const select = (id: string) => {
		setSelectedTrainerId(id);
		setListOpen(false);
	};

	return (
		<section aria-label="Roster" className="flex flex-col rounded-card bg-[var(--bg-panel)] border border-[var(--border-subtle)] lg:max-h-[calc(100dvh-8rem)] lg:sticky lg:top-6 overflow-hidden">
			{/* Phone: a strip of trainer chips; the full list opens below it. */}
			<div className="lg:hidden flex items-center gap-2 p-2">
				<div className="flex gap-2 overflow-x-auto scrollbar-none flex-1">
					{trainers.map((t) => (
						<button
							key={t.id}
							type="button"
							onClick={() => select(t.id)}
							aria-pressed={selectedTrainerId === t.id}
							className={`flex items-center gap-2 shrink-0 min-h-11 px-3 rounded-control border text-body ${selectedTrainerId === t.id ? 'bg-[var(--bg-raised)] border-[var(--color-primary)] text-[var(--text-core)]' : 'border-[var(--border-subtle)] text-[var(--text-core)]'}`}
						>
							{t.name}
							<PartyDots trainer={t} byId={byId} />
						</button>
					))}
				</div>
				<Button variant="ghost" size="sm" className="w-11 min-w-11 h-11 p-0 shrink-0" aria-label="All trainers" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}>
					<List size={18} />
				</Button>
			</div>

			<div className={`${listOpen ? 'flex' : 'hidden'} lg:flex flex-col min-h-0 flex-1 max-lg:border-t max-lg:border-[var(--border-subtle)]`}>
				<header className="max-lg:hidden flex items-center justify-between px-4 min-h-14 border-b border-[var(--border-subtle)]">
					<Typography component="h2" className="text-card text-[var(--text-core)]">Roster</Typography>
					<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">{trainers.length}</Typography>
				</header>

				<div className="p-3">
					<Input
						startIcon={<Search size={18} />}
						type="text"
						aria-label="Search trainers"
						placeholder="Search trainers..."
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>

				<div className="flex-1 overflow-y-auto custom-scrollbar px-3 pb-3 space-y-3">
					{loading ? (
						<div className="flex items-center gap-2 h-24 text-meta text-[var(--text-subtle)]">
							<Loader2 className="animate-spin" size={18} /> Loading...
						</div>
					) : (
						groups.map(({ category, stored, members }) => {
							const categoryTrainers = members.filter(matches);
							if (q && categoryTrainers.length === 0) return null;
							const expanded = isExpanded(category.id);
							return (
								<div key={category.id}>
									<div className="group flex items-center justify-between gap-1">
										<button
											type="button"
											onClick={() => toggleCategory(category.id)}
											aria-expanded={expanded}
											className="flex items-center gap-1 flex-1 min-h-11 text-label uppercase text-[var(--text-subtle)] hover:text-[var(--text-core)] text-left"
										>
											{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
											{category.name}
											<Typography component="span" className="ml-auto tabular-nums">{members.length}</Typography>
										</button>
										{category.isDefault ? <div className="w-11 shrink-0" aria-hidden="true" /> : (
											<Button
												variant="ghost"
												size="sm"
												className="w-11 min-w-11 h-11 p-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:opacity-100 pointer-coarse:opacity-100"
												title="Delete category"
												aria-label={`Delete ${category.name} Category`}
												onClick={() => handleDeleteCategory(category.id, category.name)}
											>
												<Trash2 size={14} />
											</Button>
										)}
									</div>

									{expanded && (
										<ul className="space-y-1">
											{categoryTrainers.map((trainer) => {
												const selected = selectedTrainerId === trainer.id;
												return (
													<li key={trainer.id} className="group relative">
														<button
															type="button"
															onClick={() => select(trainer.id)}
															aria-current={selected ? 'true' : undefined}
															className={`w-full flex items-center justify-between gap-2 min-h-11 pl-3 pr-12 rounded-control border text-left transition-colors ${selected
																? 'bg-[var(--bg-raised)] border-[var(--color-primary)]'
																: 'border-transparent hover:bg-[var(--bg-raised)]'}`}
														>
															<Typography component="span" title={trainer.name} className="text-body font-medium text-[var(--text-core)] line-clamp-2 break-words min-w-0 py-1">{trainer.name}</Typography>
															<PartyDots trainer={trainer} byId={byId} />
														</button>
														<Button
															variant="ghost"
															size="sm"
															aria-label={`Delete ${trainer.name}`}
															onClick={(e) => handleDeleteTrainer(e, trainer.id, trainer.name)}
															className="!absolute right-0 top-0 w-11 min-w-11 h-11 p-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 focus-visible:opacity-100"
														>
															<Trash2 size={16} />
														</Button>
													</li>
												);
											})}
											{stored && <li>
												<button
													type="button"
													onClick={() => handleNewTrainer(category.id)}
													className="w-full flex items-center gap-2 min-h-11 px-3 rounded-control text-meta text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)]"
												>
													<Plus size={16} /> Add Trainer
												</button>
											</li>}
										</ul>
									)}
								</div>
							);
						})
					)}
				</div>

				<div className="p-3 border-t border-[var(--border-subtle)]">
					<Button variant="ghost" fullWidth onClick={handleNewCategory}>
						<Plus size={18} /> New Category
					</Button>
				</div>
			</div>
		</section>
	);
};
