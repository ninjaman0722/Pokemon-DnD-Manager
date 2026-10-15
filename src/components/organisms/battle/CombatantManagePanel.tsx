import type { Combatant } from '../PokemonCombatCard';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { NumberInput } from '../../atoms/NumberInput';
import { Slider } from '../../atoms/Slider';
import { ConditionToggle } from '../../molecules/ConditionToggle';

const STATUSES = ['Burned', 'Paralyzed', 'Poisoned', 'Badly Poisoned', 'Asleep', 'Frozen', 'Confused'];
const STATS = ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];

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
	return (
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
						value={hp}
						onChange={(val) => onHpChange(val)}
						compact
						className={`w-20 font-black text-md ${hp < combatant.max_hp * 0.2 ? 'text-[var(--color-hp-low)]' : hp < combatant.max_hp * 0.5 ? 'text-[var(--color-hp-med)]' : 'text-[var(--color-hp-high)]'}`}
					/>
					<Typography variant="body" as="span" className="opacity-60 text-sm font-bold">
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
							onToggle={() => onToggleStatus(s)}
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
										onClick={() => onModifyStage(stat, -1)}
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
