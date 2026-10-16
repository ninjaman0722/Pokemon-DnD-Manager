import { useState } from 'react';
import type { Combatant } from '../PokemonCombatCard';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { disabledMoveReason, usableMoves } from '../../../engine/battleSetup';
import { TYPE_COLORS } from '../../../utils/constants';
import { BagPanel } from './TrainerActionTabs';

interface CombatantActionMenuProps {
	combatant: Combatant;
	queuedAction?: any;
	/** The special transformation the FIGHT action can toggle (Mega Evolve, Ultra Burst, Terastallize) */
	transformLabel?: string;
	transformOn: boolean;
	onToggleTransform?: () => void;
	onQueueAction?: (id: string, action: any) => Promise<void>;
	onCancelAction?: (id: string) => Promise<void>;
	onEnterTargetingMode?: (attackerId: string, moveName: string) => Promise<void>;
	onActionTriggered: (attacker: Combatant, defender: Combatant, moveName: string) => void;
	/** Moves whose data failed to load (useMoveDetails): shown as failed rather than loading */
	failedMoves?: string[];
	potentialTargets: Combatant[];
	switchOptions: Combatant[];
	/** The owning trainer's Bag and party (ITEM: pick an item, then who it is used on) */
	bag?: { inventory: any; party: Combatant[] };
	onClose: () => void;
}

/** The combat card's action popover: the queued action (and Cancel), or FIGHT (moves, then a target) / SWITCH / ITEM. */
export function CombatantActionMenu({
	combatant, queuedAction, transformLabel, transformOn, onToggleTransform, onQueueAction, onCancelAction, onEnterTargetingMode,
	onActionTriggered, failedMoves, potentialTargets, switchOptions, bag, onClose
}: CombatantActionMenuProps) {
	const [selectedMove, setSelectedMove] = useState<string | null>(null);
	const [actionTab, setActionTab] = useState<'FIGHT' | 'SWITCH' | 'ITEM'>('FIGHT');
	const executeAction = (target: Combatant) => {
		if (!selectedMove) return;
		onActionTriggered(combatant, target, selectedMove);
		onClose();
		setSelectedMove(null);
	};
	return (
		<Card variant="glass"
			padding="md"
			className="absolute top-full left-0 mt-2 w-full z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150" elevation={1}>
			{queuedAction ? (
				<div className="text-center py-2 space-y-3">
					<Typography variant="body" className="text-xs font-bold">
						Action Confirmed: <strong className="text-highlight-400 font-black tracking-wider capitalize">
							{queuedAction.type === 'FIGHT' ? `FIGHT (${queuedAction.moveName?.replace(/-/g, ' ')})` : queuedAction.type === 'SWITCH' ? `SWITCH` : queuedAction.type === 'ITEM' && queuedAction.itemKey ? `ITEM (${String(queuedAction.itemKey).replace(/-/g, ' ')}${queuedAction.itemMove ? `: ${String(queuedAction.itemMove).replace(/-/g, ' ')}` : ''})` : queuedAction.type}
							{queuedAction.transform && transformLabel ? ` + ${transformLabel}` : ''}
						</strong>
					</Typography>
					{onCancelAction && (
						<Button
							variant="action"
							size="sm"
							onClick={async () => {
								await onCancelAction(combatant.id);
								onClose();
							}}
							className="w-full text-xs py-2 bg-[var(--color-danger)]/20 hover:bg-[var(--color-danger)]/40 border-[var(--color-danger)] cursor-pointer text-[var(--text-core)]"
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
							className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'FIGHT' ? 'bg-[var(--color-danger)]/20 text-[var(--text-core)] border border-[var(--color-danger)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
						>
							FIGHT
						</button>
						<button
							onClick={() => setActionTab('SWITCH')}
							className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'SWITCH' ? 'bg-[var(--color-primary)]/20 text-[var(--text-core)] border border-[var(--color-primary)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
						>
							SWITCH
						</button>
						<button
							onClick={() => setActionTab('ITEM')}
							className={`text-[10px] uppercase font-extrabold tracking-widest px-4 py-2.5 min-h-[44px] flex items-center justify-center rounded cursor-pointer transition-colors ${actionTab === 'ITEM' ? 'bg-[var(--color-success)]/20 text-[var(--text-core)] border border-[var(--color-success)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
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
									className={`w-full mb-2 min-h-[44px] rounded-xl border-2 text-xs font-black uppercase tracking-widest cursor-pointer transition-colors ${transformOn ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)]' : 'border-[var(--color-primary)]/50 text-[var(--color-primary)]'}`}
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
										<strong className="text-[10px] normal-case tracking-wider">Hover card for full Move Description</strong>
									</Typography>
									<div className="grid grid-cols-1 gap-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
										{usableMoves(combatant).length > 0 ? (
											usableMoves(combatant).map((m) => {
												const detail = combatant.moves_details?.[m];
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
															<Typography component="span" className="text-[10px] font-mono">{failedMoves?.includes(m) ? 'Failed to load' : 'Loading Details...'}</Typography>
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
																	onClose();
																} else {
																	setSelectedMove(m);
																}
															}}
															data-testid={`move-${m}`}
															disabled={!!blockedBy}
															className={`w-full flex flex-col items-start gap-1 p-2.5 h-auto text-left border transition-all rounded-xl shadow-sm ${blockedBy ? 'border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 opacity-60 cursor-not-allowed' : 'cursor-pointer border-[var(--border-subtle)] hover:border-highlight-500/50 bg-[var(--bg-panel)]/40 hover:bg-[var(--bg-surface)]/40'}`}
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
													onClose();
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
								{switchOptions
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
												onClose();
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
								{switchOptions.length === 0 && (
										<Typography variant="caption" color="subtle" className="italic py-2 text-center block">
											No benched teammates available.
										</Typography>
									)}
							</div>
						</div>
					)}
		
					{actionTab === 'ITEM' && (
						bag ? (
							<BagPanel inventory={bag.inventory} party={bag.party} emptyText="This trainer has no items usable in battle."
								onUse={async (itemKey, targetId, itemMove) => {
									if (onQueueAction) await onQueueAction(combatant.id, { type: 'ITEM', itemKey, targetId, ...(itemMove ? { itemMove } : {}) });
									onClose();
								}} />
						) : (
							<Typography variant="body" color="subtle" className="text-xs italic py-4 text-center block">
								A wild Pokémon has no Bag.
							</Typography>
						)
					)}
				</>
			)}
		</Card>
	);
}
