import type { Combatant } from '../PokemonCombatCard';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { NumberInput } from '../../atoms/NumberInput';
import { Slider } from '../../atoms/Slider';
import { ConditionToggle } from '../../molecules/ConditionToggle';
import { useStatusOptions } from '../../../hooks/useStatusOptions';
import { displayName } from '../../../utils/slug';
import { normalizeStatStages, statusId } from '../../../engine/rules/ruleHelpers';

/** The engine's stat-stage keys (what the turn reads and writes) and their labels */
const STATS: [string, string][] = [['attack', 'Attack'], ['defense', 'Defense'], ['special-attack', 'Sp. Atk'], ['special-defense', 'Sp. Def'], ['speed', 'Speed'], ['accuracy', 'Accuracy'], ['evasion', 'Evasion']];

interface CombatantManagePanelProps {
	combatant: Combatant;
	/** The HP shown (optimistic while a change is saving) */
	hp: number;
	onHpChange: (hp: number) => void;
	onToggleStatus: (status: string) => void;
	onModifyStage: (stat: string, delta: number) => void;
}

/** The combat card's Manage popover: HP, the major statuses and confusion, and stat stages, set by hand. */
export function CombatantManagePanel({ combatant, hp, onHpChange, onToggleStatus, onModifyStage }: CombatantManagePanelProps) {
	const statuses = useStatusOptions(combatant.campaign_id).all;
	const stages = normalizeStatStages(combatant.stat_stages);
	return (
		<Card variant="pop"
			padding="md"
			className="absolute top-full left-0 mt-2 w-full z-50 grid grid-cols-1 md:grid-cols-3 gap-6">
			{/* Column 1: HP & Vitality Adjustment */}
			<div className="space-y-4 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]/40 pb-4 md:pb-0 md:pr-2">
				<Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">HP</Typography>
				<div className="flex items-center gap-2">
					<NumberInput
						min={0}
						max={combatant.max_hp}
						value={hp}
						onChange={(val) => onHpChange(val)}
						compact
						className={`w-20 font-semibold tabular-nums ${hp < combatant.max_hp * 0.2 ? 'text-[var(--color-hp-low)]' : hp < combatant.max_hp * 0.5 ? 'text-[var(--color-hp-med)]' : 'text-[var(--color-hp-high)]'}`}
					/>
					<Typography component="span" className="text-body tabular-nums text-[var(--text-subtle)]">
						/ {combatant.max_hp}
					</Typography>
				</div>
				<div className="pt-2 px-1">
					<Slider
						min={0}
						max={combatant.max_hp}
						value={hp}
						onChange={onHpChange}
						color={hp < combatant.max_hp * 0.2 ? 'var(--color-hp-low)' : hp < combatant.max_hp * 0.5 ? 'var(--color-hp-med)' : 'var(--color-hp-high)'}
						thickness={8}
						thumbSize={20}
						aria-label="HP"
					/>
				</div>
			</div>
		
			{/* Column 2: Status Conditions */}
			<div className="space-y-4 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]/40 pb-4 md:pb-0 md:pr-2">
				<Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">Conditions</Typography>
				<div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto custom-scrollbar">
					{statuses.map((s) => (
						<ConditionToggle
							key={s}
							condition={displayName(s)}
							isActive={(combatant.status_conditions || []).some(
								(cond) => statusId(cond.type) === statusId(s),
							)}
							onToggle={() => onToggleStatus(s)}
						/>
					))}
				</div>
			</div>
		
			{/* Column 3: Stat Stages */}
			<div className="space-y-4">
				<Typography component="h4" className="text-label uppercase text-[var(--text-subtle)]">Stat stages</Typography>
				<div className="space-y-1 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
					{STATS.map(([stat, label]) => {
						const stage = stages[stat] || 0;
						return (
							<div
								key={stat}
								className="flex items-center justify-between bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-control pl-3"
							>
								<Typography component="span" className="text-meta text-[var(--text-subtle)]">{label}</Typography>
								<div className="flex items-center gap-1.5">
									<Button
										variant="ghost"
										aria-label={`Lower ${label}`}
										onClick={() => onModifyStage(stat, -1)}
										className="text-[var(--color-hp-low)] hover:opacity-80 font-black text-base w-11 h-11 p-0 flex items-center justify-center bg-transparent border-none cursor-pointer"
									>
										-
									</Button>
									<Typography
										component="span"
										className={`tabular-nums font-semibold w-6 text-center text-body ${stage > 0 ? 'text-[var(--color-hp-high)]' : stage < 0 ? 'text-[var(--color-danger)]' : 'text-[var(--text-subtle)]'}`}
									>
										{stage > 0 ? `+${stage}` : stage}
									</Typography>
									<Button
										variant="ghost"
										aria-label={`Raise ${label}`}
										onClick={() => onModifyStage(stat, 1)}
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
	);
}
