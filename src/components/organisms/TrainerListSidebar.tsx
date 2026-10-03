import {
	ChevronDown,
	ChevronRight,
	Loader2,
	PlusCircle,
	Search,
	Star,
	Trash2,
} from 'lucide-react';
import type React from 'react';
import type { Trainer, TrainerCategory } from '../../schema';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Typography } from '../atoms/Typography';
import { Input } from '../atoms/Input';
import { Select } from '../atoms/Select';

interface TrainerListSidebarProps {
	categories: TrainerCategory[];
	trainers: Trainer[];
	loading: boolean;
	selectedTrainerId: string | null;
	setSelectedTrainerId: (id: string | null) => void;
	expandedCategories: Record<string, boolean>;
	toggleCategory: (id: string) => void;
	handleDeleteCategory: (id: string, name: string) => void;
	handleDeleteTrainer: (e: React.MouseEvent, id: string, name: string) => void;
	handleNewTrainer: (categoryId: string) => void;
	handleNewCategory: () => void;
	timeOfDay: string;
	setTimeOfDay: (val: string) => void;
	weather: string;
	setWeather: (val: string) => void;
	weatherOptions: { value: string; label: string }[];
	timeOptions: { value: string; label: string }[];
}

export const TrainerListSidebar: React.FC<TrainerListSidebarProps> = ({
	categories,
	trainers,
	loading,
	selectedTrainerId,
	setSelectedTrainerId,
	expandedCategories,
	toggleCategory,
	handleDeleteCategory,
	handleDeleteTrainer,
	handleNewTrainer,
	handleNewCategory,
	timeOfDay,
	setTimeOfDay,
	weather,
	setWeather,
	weatherOptions,
	timeOptions
}) => {
	const isExpanded = (categoryId: string) =>
		expandedCategories[categoryId] !== false;

	return (
		<Card variant="glass"
			className="flex flex-col h-full max-h-[calc(100dvh-3rem)] relative overflow-hidden" elevation={1}>
			<div className="absolute top-0 left-0 w-full h-1 bg-[var(--color-primary)]"></div>
			<div className="grid grid-cols-2 gap-2 mb-4 shrink-0 pt-2">
				<Select
					value={timeOfDay}
					onChange={(e) => setTimeOfDay(e.target.value)}
					className="text-xs py-2 px-2"
				>
					{timeOptions.map(opt => (
						<option key={opt.value} value={opt.value}>{opt.label}</option>
					))}
				</Select>
				<Select
					value={weather}
					onChange={(e) => setWeather(e.target.value)}
					className="text-xs py-2 px-2"
				>
					{weatherOptions.map(opt => (
						<option key={opt.value} value={opt.value}>{opt.label}</option>
					))}
				</Select>
			</div>

			<div className="relative mb-4 flex-shrink-0">
				<Search
					className="absolute left-3 top-1/2 transform -translate-y-1/2 opacity-50"
					size={18}
				/>
				<Input
					type="text"
					placeholder="Search trainers..."
					className="pl-10 pr-4 py-2"
				/>
			</div>

			<div className="flex-grow overflow-y-auto pr-2 custom-scrollbar space-y-4">
				{loading ? (
					<div className="flex justify-center items-center h-32 opacity-50">
						<Loader2 className="animate-spin mr-2" /> Loading...
					</div>
				) : (
					categories.map((category) => {
						const categoryTrainers = trainers.filter(
							(t) => t.categoryId === category.id,
						);
						const expanded = isExpanded(category.id);

						return (
							<div key={category.id} className="space-y-1">
								<div
									className="w-full flex justify-between items-center px-2 py-2.5 min-h-[44px] cursor-pointer group hover:bg-[var(--bg-panel)] rounded transition-colors text-left"
									onClick={() => toggleCategory(category.id)}
								>
									<Typography
										variant="label"
										color="subtle"
										className="flex items-center gap-2 group-hover:opacity-100 transition-opacity"
									>
										{expanded ? (
											<ChevronDown size={14} />
										) : (
											<ChevronRight size={14} />
										)}
										{category.name}
									</Typography>
									<div className="flex gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
										{!category.isDefault && (
											<Button
												variant="danger"
												size="sm"
												className="w-11 h-11 flex items-center justify-center p-0"
												title="Delete Category"
												aria-label={`Delete ${category.name} Category`}
												onClick={(e) => {
													e.stopPropagation();
													handleDeleteCategory(category.id, category.name);
												}}
											>
												<Trash2 size={14} />
											</Button>
										)}
									</div>
								</div>

								{expanded && (
									<div className="space-y-2 pl-2">
										{categoryTrainers.map((trainer) => (
											<div
												key={trainer.id}
												onClick={() => setSelectedTrainerId(trainer.id)}
												className={`w-full p-3 rounded-xl cursor-pointer transition-all border text-left flex justify-between items-center group
                          ${selectedTrainerId === trainer.id
														? 'bg-[var(--color-primary)]/10 border-[var(--color-primary)]/40 shadow-[var(--shadow-card)]/15'
														: 'bg-[var(--bg-panel)] border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]'
													}`}
											>
												<div>
													<Typography
														variant="h4"
														className={`${selectedTrainerId === trainer.id ? 'text-[var(--color-primary)] font-bold' : 'text-[var(--text-core)]'}`}
													>
														{trainer.name}
													</Typography>
													<div className="flex gap-2 items-center mt-1">
														<Typography component="span" className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-core)] opacity-80 font-medium">
															{trainer.role}
														</Typography>
														<Typography
															variant="caption"
															color="subtle"
															className="flex items-center gap-1"
														>
															<Star size={12} />{' '}
															{trainer.active_party?.length || 0}/6
														</Typography>
													</div>
												</div>
												<Button
													variant="danger"
													size="sm"
													aria-label={`Delete ${trainer.name}`}
													onClick={(e) => {
														e.stopPropagation();
														handleDeleteTrainer(e, trainer.id, trainer.name);
													}}
													className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 focus:opacity-100 transition-opacity w-11 h-11 flex items-center justify-center p-0"
												>
													<Trash2 size={18} />
												</Button>
											</div>
										))}
										<Button
											variant="ghost"
											size="sm"
											fullWidth
											onClick={() => handleNewTrainer(category.id)}
											className="mt-1 border-2 border-dashed border-[var(--border-subtle)]"
										>
											<PlusCircle size={16} /> Add Trainer
										</Button>
									</div>
								)}
							</div>
						);
					})
				)}
			</div>

			<div className="pt-4 border-t border-[var(--border-subtle)] mt-2 flex-shrink-0">
				<Button
					variant="action"
					fullWidth
					onClick={handleNewCategory}
					className="text-[var(--color-primary)]"
				>
					<PlusCircle size={18} /> New Category
				</Button>
			</div>
		</Card>
	);
};
