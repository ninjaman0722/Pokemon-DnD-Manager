'use client';

import { CircleDot, SlidersHorizontal, Swords, X } from 'lucide-react';
import type React from 'react';
import { startTransition, useOptimistic, useState } from 'react';
import type { PokemonInstance, StatusCondition } from '../../schema';
import { Tag } from '../atoms/Tag';
import { StatusTag } from '../atoms/StatusTag';
import { TypeBadge } from '../atoms/TypeBadge';
import { ProgressBar } from '../atoms/ProgressBar';
import { Button } from '../atoms/Button';
import { Card } from '../atoms/Card';
import { Sprite } from '../atoms/PokemonSprite';
import { Typography } from '../atoms/Typography';
import { CombatantManagePanel } from './battle/CombatantManagePanel';
import { CombatantActionMenu } from './battle/CombatantActionMenu';
import { benchCanReplace } from '../../engine/battleSetup';
import { statusTagProps } from '../../utils/statusTag';
import { displayName, pokemonName } from '../../utils/slug';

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

	const [showStatusMenu, setShowStatusMenu] = useState(false);
	const [showActionMenu, setShowActionMenu] = useState(false);

	const isMenuOpen = showActionMenu || showStatusMenu;
	// Bench channeling: only the same trainer's conscious benched Pokémon can switch in
	const switchOptions = benchedTeammates.filter(b => b.current_hp > 0 && benchCanReplace(combatant, b));


	if (isBenched) {
		return (
			<Card variant="well" padding="sm" className="flex items-center gap-3 w-full min-h-14">
				<Sprite
					url={combatant.sprite_url}
					name={combatant.name}
					isShiny={combatant.is_shiny}
					gender={combatant.gender}
					sprites={combatant.sprites}
					isFainted={combatant.current_hp <= 0}
					slot="icon"
				/>
				<div className="min-w-0 flex-1">
					<div className="text-body font-semibold text-[var(--text-core)] truncate">
						{pokemonName({ name: combatant.name || combatant.species_id })} <Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)]">Lv {combatant.level}</Typography>
					</div>
					<Typography component="p" className="text-meta tabular-nums text-[var(--text-subtle)]">
						HP {combatant.current_hp}/{combatant.max_hp} · Benched
					</Typography>
				</div>
				{combatant.original_trainer && <Tag>{combatant.original_trainer}</Tag>}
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

	const sideBorder = combatant.side === 'player' ? 'border-[var(--color-primary)]' : 'border-[var(--color-danger)]';
	const queuedText = queuedAction
		? queuedAction.type === 'FIGHT' ? `Fight · ${displayName(queuedAction.moveName || '')}` : displayName(String(queuedAction.type).toLowerCase())
		: null;

	return (
		<Card data-testid={`combatant-card-${combatant.name}`}
			padding="none"
			// Side colour is the one stripe that carries information (SYSTEM.md §1): a 1px border on the whole card.
			className={`overflow-visible transition-colors relative ${isMenuOpen ? 'z-40' : ''} ${isFainted
				? `opacity-60 grayscale ${sideBorder}`
				: isSelected
					? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)] z-10'
					: isSelectable
						? 'border-dashed border-[var(--color-primary)] cursor-pointer hover:bg-[var(--bg-raised)]'
						: sideBorder
				} `}
			onClick={isSelectable && onCardClick ? onCardClick : undefined}>
			<div className="p-card-sm flex items-center gap-3 relative">
				<div className="size-20 shrink-0 bg-[var(--bg-surface)] rounded-control flex items-center justify-center border border-[var(--border-subtle)] relative overflow-hidden">
					<Sprite
						url={combatant.sprite_url}
						name={combatant.name}
						isShiny={combatant.is_shiny}
						gender={combatant.gender}
						sprites={combatant.sprites}
						slot="tile"
					/>
					{isSelected && (
						<div className="absolute inset-x-0 bottom-0 bg-[var(--color-primary)] text-[var(--color-on-primary)] text-center">
							<Typography component="span" className="text-label uppercase">{selectedLabel || 'Target'}</Typography>
						</div>
					)}
				</div>

				<div className="flex-1 min-w-0">
					<div className="flex justify-between items-start gap-2 mb-1">
						<div className="flex items-center gap-1.5 flex-wrap min-w-0">
							<Typography component="h3" className="text-card text-[var(--text-core)] truncate">
								{pokemonName({ name: combatant.name || combatant.species_id })}
							</Typography>
							{combatant.original_trainer && <Tag>{combatant.original_trainer}</Tag>}
							{queuedText && <Tag className="bg-[var(--color-success)]/15">{queuedText}</Tag>}
						</div>
						<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">Lv {combatant.level}</Typography>
					</div>
					<div className="flex flex-wrap gap-1 mb-2 min-h-5">
						{(combatant.types || []).map((t) => <TypeBadge key={t} type={t} size="sm" />)}
					</div>
					<div className="w-full select-none">
						<ProgressBar current={optimisticHp} max={combatant.max_hp} />
						<div className="flex justify-between text-meta tabular-nums text-[var(--text-subtle)] mt-1">
							<Typography component="span">HP</Typography>
							<Typography component="span" className="text-[var(--text-core)]">{optimisticHp} / {combatant.max_hp}</Typography>
						</div>
					</div>
				</div>
			</div>

			{/* Actions: always visible (SYSTEM.md §10) */}
			<div className="p-2 flex gap-2 items-center border-t border-[var(--border-subtle)] flex-wrap relative">
				<Button
					variant="action"
					size="sm"
					aria-expanded={showStatusMenu}
					onClick={() => {
						setShowStatusMenu(!showStatusMenu);
						setShowActionMenu(false);
					}}
					className={showStatusMenu ? '!border-[var(--color-primary)]' : ''}
				>
					<SlidersHorizontal size={16} /> Manage
				</Button>

				<Button
					variant="action"
					size="sm"
					disabled={isFainted}
					aria-expanded={showActionMenu}
					onClick={() => {
						setShowActionMenu(!showActionMenu);
						setShowStatusMenu(false);
					}}
					data-testid="action-button"
					className={showActionMenu ? '!border-[var(--color-primary)]' : ''}
				>
					<Swords size={16} /> Action
				</Button>

				{onCatchTriggered &&
					combatant.side === 'opponent' &&
					!isFainted &&
					(!combatant.owner_id || combatant.owner_id === 'wild') && (
						<Button variant="action" size="sm" onClick={() => onCatchTriggered(combatant)}>
							<CircleDot size={16} /> Catch
						</Button>
					)}

				{/* Active conditions: tap to clear */}
				{(combatant.status_conditions || []).map((status) => (
					<Button
						key={status.type}
						variant="ghost"
						title={`Clear ${status.type}`}
						onClick={() => toggleStatus(status.type)}
						className="min-w-11 h-11 px-1"
					>
						<StatusTag status={status.type} {...statusTagProps(status.type)} />
					</Button>
				))}

				{/* Active Stat Stages */}
				{Object.entries(combatant.stat_stages || {}).map(([stat, stage]) => {
					if (stage === 0) return null;
					const isPos = stage > 0;
					return (
						<Tag key={stat} className={`pr-0 tabular-nums ${isPos ? 'text-[var(--color-hp-high)]' : 'text-[var(--color-danger)]'}`}>
							{stat.substring(0, 3)} {isPos ? `+${stage}` : stage}
							<Button aria-label={`Reset ${stat} stage`}
								variant="ghost"
								onClick={() => modifyStatStage(stat, -stage)}
								className="min-w-0 w-11 h-11 p-0 -my-3 bg-transparent"
							>
								<X size={12} />
							</Button>
						</Tag>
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
