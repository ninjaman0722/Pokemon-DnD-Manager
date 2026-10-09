'use client';

import { X } from 'lucide-react';
import type React from 'react';
import { startTransition, useOptimistic, useState, useEffect } from 'react';
import type { PokemonInstance, StatusCondition } from '../../schema';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Sprite } from '../atoms/PokemonSprite';
import { Typography } from '../atoms/Typography';
import { NumberInput } from '../atoms/NumberInput';
import { Slider } from '../atoms/Slider';
import { ConditionToggle } from '../molecules/ConditionToggle';
import { fetchMoveData } from '../../utils/pokeApi';
import { disabledMoveReason } from '../../engine/battleSetup';
import { STATUS_COLORS, TYPE_COLORS } from '../../utils/constants';

// This is an extended interface specifically for the VTT Combatant
export interface Combatant extends PokemonInstance {
	side: 'player' | 'opponent';
	initiative: number;
	tabletop_mechanics?: {
		grid_movement: number;
		catch_dc_base: number;
	};
	moves_details?: Record<string, any>;
	active_perks?: any[];
	custom_ability?: any;
}

interface PokemonCombatCardProps {
	combatant: Combatant;
	allTargets: Combatant[];
	onUpdate: (id: string, updates: Partial<PokemonInstance>) => Promise<void>;
	onActionTriggered: (
		attacker: Combatant,
		defender: Combatant,
		moveName: string,
	) => void;
	onCatchTriggered?: (combatant: Combatant) => void;
	isBenched?: boolean;
	queuedAction?: any;
	/** The special transformation the FIGHT action can toggle (Mega Evolve, Ultra Burst, Terastallize) */
	transformLabel?: string;
	transformOn?: boolean;
	onToggleTransform?: () => void;
	onQueueAction?: (id: string, action: any) => Promise<void>;
	onCancelAction?: (id: string) => Promise<void>;
	onDeploy?: (id: string) => Promise<void>;
	onBench?: (id: string) => Promise<void>;
	benchedTeammates?: Combatant[];
	isSelectable?: boolean;
	isSelected?: boolean;
	onCardClick?: () => void;
	onEnterTargetingMode?: (attackerId: string, moveName: string) => Promise<void>;
	selectedLabel?: string;
}

const STATUSES = [
	'Burned',
	'Paralyzed',
	'Poisoned',
	'Badly Poisoned',
	'Asleep',
	'Frozen',
	'Confused',
];
const STATS = ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];

export const PokemonCombatCard: React.FC<PokemonCombatCardProps> = ({
	combatant,
	allTargets,
	onUpdate,
	onActionTriggered,
	onCatchTriggered,
	isBenched = false,
	queuedAction = null,
	transformLabel,
	transformOn = false,
	onToggleTransform,
	onQueueAction,
	onCancelAction,
	onDeploy: _onDeploy,
	onBench: _onBench,
	benchedTeammates = [],
	isSelectable = false,
	isSelected = false,
	onCardClick,
	onEnterTargetingMode,
	selectedLabel,
}) => {
	// Use React 19's useOptimistic to prevent UI stutter when the DM rapidly adjusts HP
	const [optimisticHp, addOptimisticHp] = useOptimistic(
		combatant.current_hp,
		(_state: number, newHp: number) => newHp,
	);

	const isFainted = optimisticHp === 0;
	const hpPercent = (optimisticHp / combatant.max_hp) * 100;

	const [showStatusMenu, setShowStatusMenu] = useState(false);
	const [showActionMenu, setShowActionMenu] = useState(false);
	const [selectedMove, setSelectedMove] = useState<string | null>(null);
	const [actionTab, setActionTab] = useState<'FIGHT' | 'SWITCH' | 'ITEM'>('FIGHT');

	const isMenuOpen = showActionMenu || showStatusMenu;

	// Local state to store PokéAPI/Custom moves details
	const [moveDetails, setMoveDetails] = useState<Record<string, any>>({});

	useEffect(() => {
		let isMounted = true;
		const loadMoveDetails = async () => {
			const details: Record<string, any> = {};
			const moves = (combatant.moveset || []).filter(Boolean) as string[];
			for (const m of moves) {
				if (!isMounted) return;
				try {
					const data = await fetchMoveData(m);
					if (!isMounted) return;
					details[m] = data;
				} catch (e) {
					if (!isMounted) return;
					console.warn("Failed to load details for move", m, e);
					details[m] = { name: m, type: 'normal', category: 'physical', power: null, accuracy: null, pp: 35 };
				}
			}
			if (isMounted) {
				setMoveDetails(details);
			}
		};
		loadMoveDetails();
		return () => {
			isMounted = false;
		};
	}, [combatant.moveset]);

	if (isBenched) {
		return (
			<Card padding="none"
				className="opacity-70 border-dashed border-[var(--border-subtle)] bg-[var(--bg-panel)]/40 p-2.5 flex items-center justify-between gap-4 w-full" elevation={1}>
				<div className="flex items-center gap-3">
					<div className="w-10 h-10 bg-[var(--bg-surface)] rounded border border-[var(--border-subtle)] flex items-center justify-center grayscale shrink-0">
						<Sprite
							url={combatant.sprite_url}
							name={combatant.name}
							isShiny={combatant.is_shiny}
							gender={combatant.gender}
							sprites={combatant.sprites}
							size="sm"
						/>
					</div>
					<div>
						<Typography variant="body" className="capitalize text-xs font-bold leading-tight">
							{combatant.name || combatant.species_id} <strong className="opacity-60 text-[10px] font-normal">Lv. {combatant.level}</strong>
						</Typography>
						<Typography variant="caption" className="text-[10px] text-[var(--text-subtle)]">
							HP: {combatant.current_hp}/{combatant.max_hp} • BENCHED
						</Typography>
						{combatant.original_trainer && (
							<Typography variant="caption" className="text-[10px] font-black text-[var(--color-primary)] block mt-0.5 uppercase tracking-wide">
								Owner: {combatant.original_trainer}
							</Typography>
						)}
					</div>
				</div>
				{/* Removed Deploy Button: deployment should be locked to structured format slots */}
				<div className="flex gap-2" />
			</Card>
		);
	}

	const potentialTargets = allTargets.filter(
		(c) => c.side !== combatant.side && c.current_hp > 0,
	);

	const toggleStatus = async (statusName: string) => {
		const current = combatant.status_conditions || [];
		const hasStatus = current.some((s) => s.type === statusName);

		let newConditions: StatusCondition[] = [];
		if (hasStatus) {
			newConditions = current.filter((s) => s.type !== statusName);
		} else {
			newConditions = [
				...current,
				{ type: statusName as StatusCondition['type'], turns_active: 0 },
			];
		}
		await onUpdate(combatant.id, { status_conditions: newConditions });
	};

	const modifyStatStage = async (stat: string, delta: number) => {
		const current = combatant.stat_stages || {};
		const currentVal = current[stat] || 0;
		const newVal = Math.max(-6, Math.min(6, currentVal + delta));
		await onUpdate(combatant.id, {
			stat_stages: { ...current, [stat]: newVal },
		});
	};

	const handleHpSliderChange = async (newHp: number) => {
		const clampedHp = Math.max(0, Math.min(combatant.max_hp, newHp));
		startTransition(() => {
			addOptimisticHp(clampedHp);
		});
		try {
			await onUpdate(combatant.id, { current_hp: clampedHp });
		} catch (e) {
			console.error("Failed to update HP:", e);
		}
	};

	const executeAction = (target: Combatant) => {
		if (!selectedMove) return;
		onActionTriggered(combatant, target, selectedMove);
		setShowActionMenu(false);
		setSelectedMove(null);
	};

	return (
		<Card data-testid={`combatant-card-${combatant.name}`}
			padding="none"
			className={`overflow-visible transition-all relative ${isMenuOpen ? 'z-40 shadow-2xl scale-[1.005]' : ''} ${isFainted
				? 'opacity-60 grayscale'
				: isSelected
					? 'border-amber-400 ring-4 ring-amber-400/60 shadow-[var(--shadow-card)] scale-[1.02] z-10'
					: isSelectable
						? 'border-dashed border-cyan-400/80 shadow-[var(--shadow-card)] animate-pulse cursor-pointer'
						: combatant.side === 'player'
							? 'border-[var(--color-primary)] shadow-[var(--shadow-card)]'
							: 'border-[var(--color-hp-low)] shadow-[var(--shadow-card)]'
				} `}
			onClick={isSelectable && onCardClick ? onCardClick : undefined} elevation={1}>
			<div className="p-3 flex items-center gap-4 relative">
				<div
					className={`w-16 h-16 shrink-0 bg-[var(--bg-surface)] shadow-inner rounded-lg flex items-center justify-center border-2 relative overflow-hidden ${combatant.side === 'player' ? 'border-[var(--color-primary)]/50' : 'border-[var(--color-hp-low)]/50'}`}
				>
					<Sprite
						url={combatant.sprite_url}
						name={combatant.name}
						isShiny={combatant.is_shiny}
						gender={combatant.gender}
						sprites={combatant.sprites}
						size="sm"
					/>
					{isSelected && (
						<div className="absolute inset-0 bg-amber-500/20 backdrop-blur-[0.5px] flex flex-col items-center justify-center animate-pulse">
							<Typography component="span" className="text-[9px] font-black text-amber-300 drop-shadow-[var(--shadow-card)] tracking-widest leading-none">
								{selectedLabel || 'TARGETED'}
							</Typography>
							<Typography component="span" className="text-xs mt-0.5 leading-none">🎯</Typography>
						</div>
					)}
				</div>

				<div className="flex-1">
					<div className="flex justify-between items-end mb-1">
						<div className="flex items-center gap-2 flex-wrap">
							<Typography variant="h4" className="leading-none capitalize">
								{combatant.name || combatant.species_id}
							</Typography>
							{combatant.original_trainer && (
								<Typography component="span" className="text-[10px] font-black text-[var(--color-primary)] uppercase bg-[var(--color-primary)]/40 border border-[var(--color-primary)]/20 px-1.5 py-0.5 rounded tracking-wide">
									Owner: {combatant.original_trainer}
								</Typography>
							)}
							{queuedAction && (
								<Typography component="span" className="bg-[var(--color-success)] text-[var(--color-success)] border border-[var(--color-success)]/40 text-[9px] font-black tracking-widest px-1.5 py-0.5 rounded uppercase">
									{queuedAction.type === 'FIGHT' ? `FIGHT (${queuedAction.moveName?.replace(/-/g, ' ')})` : queuedAction.type === 'SWITCH' ? `SWITCH` : queuedAction.type}
								</Typography>
							)}
						</div>
						<Typography variant="caption" className="font-mono">
							Lv. {combatant.level}
						</Typography>
					</div>

					<div className="w-full select-none">
						<div className="flex justify-between items-center mb-1">
							<Typography variant="label" color="subtle" className="text-[10px]">
								HP
							</Typography>
							<Typography variant="body" className="font-mono text-sm font-bold text-[var(--text-core)] inline-block">
								{optimisticHp} / {combatant.max_hp}
							</Typography>
						</div>
						<div className="h-3 w-full bg-[var(--bg-surface)] shadow-inner rounded-full overflow-hidden border border-[var(--border-subtle)]">
							<div
								className={`h-full transition-all duration-300 w-[var(--hp-percent)] ${hpPercent > 50 ? 'bg-[var(--color-hp-high)]' : hpPercent > 20 ? 'bg-[var(--color-hp-med)]' : 'bg-[var(--color-hp-low)]'}`}
								style={{ '--hp-percent': `${hpPercent}%` } as React.CSSProperties}
							/>
						</div>
					</div>
				</div>
			</div>

			{/* Bottom Drawer Controls */}
			<div className="bg-[var(--bg-surface)] p-2 flex gap-2 border-t border-[var(--border-subtle)] flex-wrap relative rounded-b-xl">
				<Button
					variant="action"
					size="sm"
					onClick={() => {
						setShowStatusMenu(!showStatusMenu);
						setShowActionMenu(false);
					}}
					className={`text-[11px] px-3.5 py-2.5 h-auto min-h-[44px] flex items-center justify-center font-bold uppercase tracking-wider ${showStatusMenu ? 'bg-[var(--bg-panel)] border-[var(--color-status-slp)] text-[var(--color-status-slp)]' : ''}`}
				>
					✏️ Manage
				</Button>

				<Button
					variant="action"
					size="sm"
					disabled={isFainted}
					onClick={() => {
						setShowActionMenu(!showActionMenu);
						setShowStatusMenu(false);
					}}
					data-testid="action-button"
					className={`text-[11px] px-3.5 py-2.5 h-auto min-h-[44px] flex items-center justify-center font-bold uppercase tracking-wider ${showActionMenu ? 'bg-[var(--bg-panel)] border-[var(--color-status-slp)] text-[var(--color-status-slp)]' : ''}`}
				>
					⚔️ Action
				</Button>

				{onCatchTriggered &&
					combatant.side === 'opponent' &&
					!isFainted &&
					(!combatant.owner_id || combatant.owner_id === 'wild') && (
						<Button
							variant="action"
							size="sm"
							onClick={() => onCatchTriggered(combatant)}
							className="text-[11px] px-3.5 py-2.5 h-auto min-h-[44px] flex items-center justify-center font-bold uppercase tracking-wider border-[var(--color-danger)]/30 hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] text-[var(--color-danger)]/80 bg-[var(--color-danger)]/10"
						>
							🔴 Catch
						</Button>
					)}

				{/* Active Condition Badges */}
				{(combatant.status_conditions || []).map((status) => (
					<Button
						key={status.type}
						variant="ghost"
						onClick={() => toggleStatus(status.type)}
						className="hover:opacity-80 transition-opacity min-w-0 p-0 h-auto bg-transparent border-none"
					>
						<Badge
							variant="status"
							color={STATUS_COLORS[combatant.status_conditions[0].type.toLowerCase()]}
						>
							{combatant.status_conditions[0].type}
						</Badge>
					</Button>
				))}

				{/* Active Stat Stages */}
				{Object.entries(combatant.stat_stages || {}).map(([stat, stage]) => {
					if (stage === 0) return null;
					const isPos = stage > 0;
					return (
						<div
							key={stat}
							className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded border-2 flex items-center gap-1 shrink-0 ${isPos ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)] border-[var(--color-primary)]/50' : 'bg-orange-900/20 text-orange-400 border-orange-900/50'}`}
						>
							{stat.substring(0, 3)} {isPos ? `+${stage}` : stage}
							<Button
								variant="ghost"
								onClick={() => modifyStatStage(stat, -stage)}
								className="ml-1 hover:text-[var(--text-core)] min-w-0 p-3 h-11 w-11 flex items-center justify-center bg-transparent border-none text-current relative -my-3.5 -mr-3.5"
							>
								<X size={10} />
							</Button>
						</div>
					);
				})}

				{/* Manage Popover (Consolidated HP Slider, Statuses, and Stat Stages) */}
				{showStatusMenu && (
					<Card variant="glass"
						padding="md"
						className="absolute top-full left-0 mt-2 w-full z-50 grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-top-2 duration-150 shadow-2xl border border-[var(--border-subtle)]" elevation={1}>
						{/* Column 1: HP & Vitality Adjustment */}
						<div className="space-y-4 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]/40 pb-4 md:pb-0 md:pr-2">
							<Typography
								variant="label"
								className="border-b border-[var(--border-subtle)] pb-1 block text-xs font-bold text-[var(--text-subtle)]"
							>
								❤️ HP Adjustment
							</Typography>
							<div className="flex items-center gap-2">
								<NumberInput
									min={0}
									max={combatant.max_hp}
									value={optimisticHp}
									onChange={(val) => handleHpSliderChange(val)}
									compact
									className={`w-20 font-black text-md ${optimisticHp < combatant.max_hp * 0.2 ? 'text-[var(--color-hp-low)]' : optimisticHp < combatant.max_hp * 0.5 ? 'text-[var(--color-hp-med)]' : 'text-[var(--color-hp-high)]'}`}
								/>
								<Typography variant="body" as="span" className="opacity-60 text-sm font-bold">
									/ {combatant.max_hp}
								</Typography>
							</div>
							<div className="pt-2 px-1">
								<Slider
									min={0}
									max={combatant.max_hp}
									value={optimisticHp}
									onChange={handleHpSliderChange}
									color={optimisticHp < combatant.max_hp * 0.2 ? 'var(--color-hp-low)' : optimisticHp < combatant.max_hp * 0.5 ? 'var(--color-hp-med)' : 'var(--color-hp-high)'}
									thickness={8}
									thumbSize={20}
									aria-label="HP"
								/>
							</div>
						</div>

						{/* Column 2: Status Conditions */}
						<div className="space-y-4 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]/40 pb-4 md:pb-0 md:pr-2">
							<Typography
								variant="label"
								className="border-b border-[var(--border-subtle)] pb-1 block text-xs font-bold text-[var(--text-subtle)]"
							>
								💫 Conditions
							</Typography>
							<div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto custom-scrollbar">
								{STATUSES.map((s) => (
									<ConditionToggle
										key={s}
										condition={s}
										isActive={(combatant.status_conditions || []).some(
											(cond) => cond.type === s,
										)}
										onToggle={() => toggleStatus(s)}
									/>
								))}
							</div>
						</div>

						{/* Column 3: Stat Stages */}
						<div className="space-y-4">
							<Typography
								variant="label"
								className="border-b border-[var(--border-subtle)] pb-1 block text-xs font-bold text-[var(--text-subtle)]"
							>
								📈 Stat Stages
							</Typography>
							<div className="space-y-1 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
								{STATS.map((stat) => {
									const stage = combatant.stat_stages?.[stat] || 0;
									return (
										<div
											key={stat}
											className="flex items-center justify-between text-[10px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded px-1.5 py-1"
										>
											<Typography
												variant="caption"
												color="subtle"
												className="text-[10px] font-bold"
											>
												{stat}
											</Typography>
											<div className="flex items-center gap-1.5">
												<Button
													variant="ghost"
													onClick={() => modifyStatStage(stat, -1)}
													className="text-[var(--color-hp-low)] hover:opacity-80 font-black text-base w-11 h-11 p-0 flex items-center justify-center bg-transparent border-none cursor-pointer"
												>
													-
												</Button>
												<Typography
													variant="body"
													className={`font-mono font-bold w-4 text-center text-xs ${stage > 0 ? 'text-[var(--color-hp-high)]' : stage < 0 ? 'text-[var(--color-status-brn)]' : 'text-[var(--text-core)] opacity-50'}`}
												>
													{stage > 0 ? `+${stage}` : stage}
												</Typography>
												<Button
													variant="ghost"
													onClick={() => modifyStatStage(stat, 1)}
													className="text-[var(--color-hp-high)] hover:opacity-80 font-black text-base w-11 h-11 p-0 flex items-center justify-center bg-transparent border-none cursor-pointer"
												>
													+
												</Button>
											</div>
										</div>
									);
								})}
							</div>
						</div>
					</Card>
				)}

				{/* Action Popover Menu */}
				{showActionMenu && (
					<Card variant="glass"
						padding="md"
						className="absolute top-full left-0 mt-2 w-full z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150" elevation={1}>
						{queuedAction ? (
							<div className="text-center py-2 space-y-3">
								<Typography variant="body" className="text-xs font-bold">
									Action Confirmed: <strong className="text-amber-400 font-black tracking-wider capitalize">
										{queuedAction.type === 'FIGHT' ? `FIGHT (${queuedAction.moveName?.replace(/-/g, ' ')})` : queuedAction.type === 'SWITCH' ? `SWITCH` : queuedAction.type}
										{queuedAction.transform && transformLabel ? ` + ${transformLabel}` : ''}
									</strong>
								</Typography>
								{onCancelAction && (
									<Button
										variant="action"
										size="sm"
										onClick={async () => {
											await onCancelAction(combatant.id);
											setShowActionMenu(false);
										}}
										className="w-full text-xs py-2 bg-[var(--color-danger)]/40 hover:bg-[var(--color-danger)]/60 border-[var(--color-danger)]/50 cursor-pointer text-[var(--color-danger)]"
									>
										Cancel Action
									</Button>
								)}
							</div>
						) : (
							<>
								<div className="flex gap-2 mb-3 border-b border-[var(--border-subtle)] pb-2 flex-wrap">
									<button
										onClick={() => { setActionTab('FIGHT'); setSelectedMove(null); }}
										className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'FIGHT' ? 'bg-[var(--color-danger)]/40 text-[var(--color-danger)] border border-[var(--color-danger)]/30' : 'opacity-50'}`}
									>
										FIGHT
									</button>
									<button
										onClick={() => setActionTab('SWITCH')}
										className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'SWITCH' ? 'bg-[var(--color-primary)]/40 text-[var(--color-primary)] border border-[var(--color-primary)]/30' : 'opacity-50'}`}
									>
										SWITCH
									</button>
									<button
										onClick={() => setActionTab('ITEM')}
										className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'ITEM' ? 'bg-[var(--color-success)]/40 text-[var(--color-success)] border border-[var(--color-success)]/30' : 'opacity-50'}`}
									>
										ITEM
									</button>
								</div>

								{actionTab === 'FIGHT' && (
									<>
										{transformLabel && onToggleTransform && (
											<button
												type="button"
												aria-pressed={transformOn}
												onClick={onToggleTransform}
												className={`w-full mb-2 min-h-[44px] rounded-xl border-2 text-xs font-black uppercase tracking-widest cursor-pointer transition-colors ${transformOn ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]' : 'border-[var(--color-primary)]/50 text-[var(--color-primary)]'}`}
											>
												{transformOn ? `✓ ${transformLabel} this turn` : transformLabel}
											</button>
										)}
										{!selectedMove ? (
											<>
												<Typography
													variant="label"
													className="mb-2 border-b border-[var(--border-subtle)] pb-1 block text-xs font-bold text-[var(--text-subtle)] flex justify-between"
												>
													<strong>Select Move</strong>
													<strong className="opacity-65 text-[9px] normal-case tracking-wider">Hover card for full Move Description</strong>
												</Typography>
												<div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
													{(combatant.moveset || []).length > 0 ? (
														combatant.moveset.map((m) => {
															if (!m) return null;
															const detail = moveDetails[m];
															if (!detail) {
																return (
																	<Button
																		key={m}
																		variant="action"
																		size="sm"
																		disabled
																		className="justify-between items-center py-3.5 px-3 text-xs opacity-50 bg-[var(--bg-panel)]/30 rounded-xl"
																	>
																		<Typography component="span" className="capitalize animate-pulse">{m.replace(/-/g, ' ')}</Typography>
																		<Typography component="span" className="text-[10px] font-mono">Loading Details...</Typography>
																	</Button>
																);
															}

															const typeColor = TYPE_COLORS[detail.type.toLowerCase()] || TYPE_COLORS.normal;
															const categoryIcon = detail.category === 'physical' ? '💥 Physical' : detail.category === 'special' ? '🔮 Special' : '🛡️ Status';
															// PS onDisableMove: choice lock, Disable, Taunt, Throat Chop, Heal Block, Assault Vest
															const blockedBy = disabledMoveReason(combatant, m, detail);

															return (
																<div
																	key={m}
																	title={detail.effect_text || "No custom rules assigned."}
																	className="relative group/move w-full"
																>
																	<Button
																		variant="action"
																		size="sm"
																		onClick={async (e) => {
																			e.stopPropagation();
																			if (onEnterTargetingMode) {
																				await onEnterTargetingMode(combatant.id, m);
																				setShowActionMenu(false);
																			} else {
																				setSelectedMove(m);
																			}
																		}}
																		data-testid={`move-${m}`}
																		disabled={!!blockedBy}
																		className={`w-full flex flex-col items-start gap-1 p-2.5 h-auto text-left border transition-all rounded-xl shadow-sm ${blockedBy ? 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 opacity-60 cursor-not-allowed' : 'cursor-pointer border-[var(--border-subtle)] hover:border-amber-500/50 bg-[var(--bg-panel)]/40 hover:bg-[var(--bg-surface)]/40'}`}
																	>
																		<div className="flex justify-between items-center w-full">
																			<Typography variant="body" className="font-bold capitalize text-sm text-[var(--text-core)]">
																				{detail.name || m.replace(/-/g, ' ')}
																				{blockedBy && <strong className="text-[var(--color-danger)] text-xs font-normal"> 🔒 {blockedBy}</strong>}
																			</Typography>
																			<div className="flex gap-1.5 items-center shrink-0">
																				<Typography component="span" className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border tracking-widest ${typeColor}`}>
																					{detail.type}
																				</Typography>
																				<Typography component="span" className="text-[9px] font-bold opacity-75 shrink-0">
																					{categoryIcon}
																				</Typography>
																			</div>
																		</div>
																		<div className="flex gap-4 text-[10px] text-[var(--text-subtle)] font-mono mt-0.5">
																			<Typography component="span">BP: <strong className="text-white font-bold">{detail.power ?? '—'}</strong></Typography>
																			<Typography component="span">Acc: <strong className="text-white font-bold">{detail.accuracy ? `${detail.accuracy}%` : '—'}</strong></Typography>
																			<Typography component="span">PP: <strong className="text-white font-bold">{detail.pp ?? '—'}</strong></Typography>
																		</div>
																	</Button>
																</div>
															);
														})
													) : (
														<Typography
															variant="caption"
															color="subtle"
															className="col-span-2 italic py-2 text-center block"
														>
															No moves assigned.
														</Typography>
													)}
												</div>
											</>
										) : (
											<>
												<div className="flex justify-between items-center mb-2 border-b border-[var(--border-subtle)] pb-1">
													<Typography
														variant="caption"
														color="subtle"
														className="text-[10px]"
													>
														Target for{' '}
														<strong className="text-[var(--color-danger)] capitalize font-bold">
															{selectedMove.replace(/-/g, ' ')}
														</strong>
													</Typography>
													<Button
														variant="ghost"
														size="sm"
														onClick={() => setSelectedMove(null)}
														className="text-xs py-0 h-auto min-h-0 cursor-pointer"
													>
														Back
													</Button>
												</div>
												<div className="space-y-1 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
													{potentialTargets.map((t) => (
														<Button
															key={t.id}
															variant="action"
															size="sm"
															onClick={async () => {
																if (onQueueAction) {
																	await onQueueAction(combatant.id, {
																		type: 'FIGHT',
																		moveName: selectedMove,
																		targetIds: [t.id]
																	});
																} else {
																	executeAction(t);
																}
																setShowActionMenu(false);
																setSelectedMove(null);
															}}
															data-testid={`target-${t.name}`}
															className="w-full justify-between items-center h-auto py-2 text-xs cursor-pointer"
														>
															<Typography variant="body" className="font-bold truncate max-w-[75%] text-left">
																{t.name || t.species_id}
															</Typography>
															<Typography variant="label" className="text-[10px] opacity-70 font-mono shrink-0">
																Lv.{t.level}
															</Typography>
														</Button>
													))}
													{potentialTargets.length === 0 && (
														<Typography
															variant="caption"
															color="subtle"
															className="italic py-2 text-center block"
														>
															No valid targets available.
														</Typography>
													)}
												</div>
											</>
										)}
									</>
								)}

								{actionTab === 'SWITCH' && (
									<div className="space-y-2">
										<Typography
											variant="label"
											className="mb-2 border-b border-[var(--border-subtle)] pb-1 block text-xs font-bold text-[var(--text-subtle)]"
										>
											Select Teammate to Switch In
										</Typography>
										<div className="space-y-1 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
											{benchedTeammates
												.filter(b => {
													if (b.current_hp <= 0) return false;
													// Bench Channeling: Restrict switch options to benched Pokémon owned by the same trainer
													const cOwner = combatant.owner_id || '';
													const bOwner = b.owner_id || '';
													const cTrainer = (combatant.original_trainer || '').toLowerCase().trim();
													const bTrainer = (b.original_trainer || '').toLowerCase().trim();

													if (cOwner && cOwner !== 'wild') {
														if (bOwner === cOwner) return true;
													}
													if (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown') {
														if (bTrainer === cTrainer) return true;
													}
													if ((cOwner && cOwner !== 'wild') || (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown')) {
														return false;
													}
													return true;
												})
												.map((b) => (
													<Button
														key={b.id}
														variant="action"
														size="sm"
														onClick={async () => {
															if (onQueueAction) {
																await onQueueAction(combatant.id, {
																	type: 'SWITCH',
																	newPokemonId: b.id
																});
															}
															setShowActionMenu(false);
														}}
														className="w-full justify-between items-center h-auto py-2 text-xs cursor-pointer"
													>
														<Typography component="span" className="capitalize font-bold flex items-center gap-2">
															{b.name || b.species_id}
															{b.original_trainer && (
																<strong className="text-[9px] text-[var(--color-primary)] font-black uppercase bg-[var(--color-primary)]/40 px-1 py-0.5 rounded border border-[var(--color-primary)]/20 tracking-wider">
																	{b.original_trainer}
																</strong>
															)}
														</Typography>
														<Typography component="span" className="text-[10px] opacity-60 font-mono">HP: {b.current_hp}/{b.max_hp}</Typography>
													</Button>
												))}
											{benchedTeammates.filter(b => {
												if (b.current_hp <= 0) return false;

												const cOwner = combatant.owner_id || '';
												const bOwner = b.owner_id || '';
												const cTrainer = (combatant.original_trainer || '').toLowerCase().trim();
												const bTrainer = (b.original_trainer || '').toLowerCase().trim();

												if (cOwner && cOwner !== 'wild') {
													if (bOwner === cOwner) return true;
												}
												if (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown') {
													if (bTrainer === cTrainer) return true;
												}
												if ((cOwner && cOwner !== 'wild') || (cTrainer && cTrainer !== 'wild' && cTrainer !== 'unknown')) {
													return false;
												}
												return true;
											}).length === 0 && (
													<Typography variant="caption" color="subtle" className="italic py-2 text-center block">
														No benched teammates available.
													</Typography>
												)}
										</div>
									</div>
								)}

								{actionTab === 'ITEM' && (
									<div className="text-center py-4 space-y-3">
										<Typography variant="body" color="subtle" className="text-xs italic">
											Ready to use an item? Select to queue.
										</Typography>
										<Button
											variant="primary"
											size="sm"
											onClick={async () => {
												if (onQueueAction) {
													await onQueueAction(combatant.id, {
														type: 'ITEM'
													});
												}
												setShowActionMenu(false);
											}}
											className="w-full py-2 text-xs cursor-pointer"
										>
											Queue Item Use 🎒
										</Button>
									</div>
								)}
							</>
						)}
					</Card>
				)}
			</div>
		</Card>
	);
};
