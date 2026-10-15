'use client';

import { X } from 'lucide-react';
import type React from 'react';
import { startTransition, useOptimistic, useState } from 'react';
import type { PokemonInstance, StatusCondition } from '../../schema';
import { Badge } from '../atoms/Badge';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Sprite } from '../atoms/PokemonSprite';
import { Typography } from '../atoms/Typography';
import { CombatantManagePanel } from './battle/CombatantManagePanel';
import { CombatantActionMenu } from './battle/CombatantActionMenu';
import { benchCanReplace } from '../../engine/battleSetup';
import { STATUS_COLORS } from '../../utils/constants';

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
	/** Moves whose data failed to load (useMoveDetails): shown as failed rather than loading */
	failedMoves?: string[];
	/** The owning trainer's Bag and party, for the ITEM action (absent: a wild Pokémon has no Bag) */
	bag?: { inventory: any; party: Combatant[] };
}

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
	failedMoves,
	bag,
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

	const isMenuOpen = showActionMenu || showStatusMenu;
	// Bench channeling: only the same trainer's conscious benched Pokémon can switch in
	const switchOptions = benchedTeammates.filter(b => b.current_hp > 0 && benchCanReplace(combatant, b));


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

	return (
		<Card data-testid={`combatant-card-${combatant.name}`}
			padding="none"
			className={`overflow-visible transition-all relative ${isMenuOpen ? 'z-40 shadow-2xl scale-[1.005]' : ''} ${isFainted
				? 'opacity-60 grayscale'
				: isSelected
					? 'border-highlight-400 ring-4 ring-highlight-400/60 shadow-[var(--shadow-card)] scale-[1.02] z-10'
					: isSelectable
						? 'border-dashed border-frost-400/80 shadow-[var(--shadow-card)] animate-pulse cursor-pointer'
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
						<div className="absolute inset-0 bg-highlight-500/20 backdrop-blur-[0.5px] flex flex-col items-center justify-center animate-pulse">
							<Typography component="span" className="text-[9px] font-black text-highlight-300 drop-shadow-[var(--shadow-card)] tracking-widest leading-none">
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
								<Typography component="span" className="bg-[var(--color-success)]/15 text-[var(--color-success)] border border-[var(--color-success)]/40 text-[9px] font-black tracking-widest px-1.5 py-0.5 rounded uppercase">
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
							color={STATUS_COLORS[status.type.toLowerCase()]}
						>
							{status.type}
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
							className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded border-2 flex items-center gap-1 shrink-0 ${isPos ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)] border-[var(--color-primary)]/50' : 'bg-ember-900/20 text-ember-400 border-ember-900/50'}`}
						>
							{stat.substring(0, 3)} {isPos ? `+${stage}` : stage}
							<Button aria-label={`Reset ${stat} stage`}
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
					<CombatantManagePanel combatant={combatant} hp={optimisticHp} onHpChange={handleHpSliderChange} onToggleStatus={toggleStatus} onModifyStage={modifyStatStage} />
				)}

				{/* Action Popover Menu */}
				{showActionMenu && (
					<CombatantActionMenu
						combatant={combatant} queuedAction={queuedAction} transformLabel={transformLabel} transformOn={transformOn}
						onToggleTransform={onToggleTransform} onQueueAction={onQueueAction} onCancelAction={onCancelAction}
						onEnterTargetingMode={onEnterTargetingMode} onActionTriggered={onActionTriggered} failedMoves={failedMoves}
						potentialTargets={potentialTargets} switchOptions={switchOptions} bag={bag} onClose={() => setShowActionMenu(false)}
					/>
				)}
			</div>
		</Card>
	);
};
