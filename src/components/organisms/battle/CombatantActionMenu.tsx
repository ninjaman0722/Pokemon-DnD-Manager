import { useState } from 'react';
import type { Combatant } from '../PokemonCombatCard';
import { Button } from '../../atoms/Button';
import { Card } from '../../atoms/Card';
import { Typography } from '../../atoms/Typography';
import { disabledMoveReason, mustStruggle, STRUGGLE_MOVE, usableMoves } from '../../../engine/battleSetup';
import { BagPanel } from './TrainerActionTabs';
import { MoveRow } from '../../molecules/MoveRow';
import { Tabs } from '../../molecules/Tabs';
import { Tag } from '../../atoms/Tag';
import { Sprite } from '../../atoms/PokemonSprite';
import { displayName } from '../../../utils/slug';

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
		<Card variant="pop"
			padding="md"
			className="absolute top-full left-0 mt-2 w-full z-50 overflow-hidden">
			{queuedAction ? (
				<div className="space-y-3">
					<Typography component="p" className="text-body text-[var(--text-subtle)]">
						Queued: <strong className="font-semibold text-[var(--text-core)] capitalize">
							{queuedAction.type === 'FIGHT' ? `FIGHT (${displayName(queuedAction.moveName)})` : queuedAction.type === 'SWITCH' ? `SWITCH` : queuedAction.type === 'ITEM' && queuedAction.itemKey ? `ITEM (${displayName(String(queuedAction.itemKey))}${queuedAction.itemMove ? `: ${displayName(String(queuedAction.itemMove))}` : ''})` : queuedAction.type}
							{queuedAction.transform && transformLabel ? ` + ${transformLabel}` : ''}
						</strong>
					</Typography>
					{onCancelAction && (
						<Button
							variant="danger"
							size="sm"
							onClick={async () => {
								await onCancelAction(combatant.id);
								onClose();
							}}
							className="w-full"
						>
							Cancel Action
						</Button>
					)}
				</div>
			) : (
				<>
					<Tabs
						variant="segmented"
						aria-label="Action"
						className="mb-3"
						value={actionTab}
						onChange={(t) => { setActionTab(t); if (t === 'FIGHT') setSelectedMove(null); }}
						items={[{ value: 'FIGHT', label: 'Fight' }, { value: 'SWITCH', label: 'Switch' }, { value: 'ITEM', label: 'Item' }]}
					/>

					{actionTab === 'FIGHT' && (
						<>
							{transformLabel && onToggleTransform && (
								<button
									type="button"
									aria-pressed={transformOn}
									onClick={onToggleTransform}
									className={`w-full mb-2 min-h-11 rounded-control border text-body font-semibold cursor-pointer transition-colors ${transformOn ? 'bg-[var(--color-primary)] text-[var(--color-on-primary)] border-[var(--color-primary)]' : 'border-[var(--color-primary)] text-[var(--text-core)] hover:bg-[var(--bg-raised)]'}`}
								>
									{transformOn ? `${transformLabel} this turn` : transformLabel}
								</button>
							)}
							{!selectedMove ? (
								<>
									<Typography component="h4" className="mb-2 text-label uppercase text-[var(--text-subtle)]">Moves</Typography>
									<div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
										{usableMoves(combatant).length > 0 ? (
											usableMoves(combatant).map((m) => {
												const detail = combatant.moves_details?.[m];
												if (!detail) return <MoveRow key={m} moveId={m} failed={failedMoves?.includes(m)} />;
												// PS onDisableMove: choice lock, Disable, Taunt, Throat Chop, Heal Block, Assault Vest
												const blockedBy = disabledMoveReason(combatant, m, detail);
												return (
													<MoveRow
														key={m}
														moveId={m}
														moveData={detail}
														currentPp={detail.pp}
														title={detail.effect_text || 'No custom rules assigned.'}
														data-testid={`move-${m}`}
														disabled={!!blockedBy}
														note={blockedBy || undefined}
														onClick={async (e) => {
															e.stopPropagation();
															if (onEnterTargetingMode) {
																await onEnterTargetingMode(combatant.id, m);
																onClose();
															} else {
																setSelectedMove(m);
															}
														}}
													/>
												);
											})
										) : (
											<Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">No moves assigned.</Typography>
										)}
										{/* PS sim/side.ts chooseMove: every move disabled (no PP...) leaves only Struggle */}
										{mustStruggle(combatant) && (
											<MoveRow
												moveId="Struggle"
												moveData={STRUGGLE_MOVE}
												data-testid="move-Struggle"
												onClick={async (e) => {
													e.stopPropagation();
													if (onEnterTargetingMode) {
														await onEnterTargetingMode(combatant.id, 'Struggle');
														onClose();
													} else {
														setSelectedMove('Struggle');
													}
												}}
											/>
										)}
									</div>
								</>
							) : (
								<>
									<div className="flex justify-between items-center mb-2 border-b border-[var(--border-subtle)] pb-1">
										<Typography component="span" className="text-meta text-[var(--text-subtle)]">
											Target for <strong className="font-semibold text-[var(--text-core)]">{displayName(selectedMove)}</strong>
										</Typography>
										<Button
											variant="ghost"
											size="sm"
											onClick={() => setSelectedMove(null)}
											className="text-body"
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
												className="w-full !justify-between text-body"
											>
												<Typography component="span" className="truncate text-left">{t.name || t.species_id}</Typography>
												<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">Lv {t.level}</Typography>
											</Button>
										))}
										{potentialTargets.length === 0 && (
											<Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">No valid targets available.</Typography>
										)}
									</div>
								</>
							)}
						</>
					)}
		
					{actionTab === 'SWITCH' && (
						<div className="space-y-2">
							<Typography component="h4" className="mb-2 text-label uppercase text-[var(--text-subtle)]">Switch in</Typography>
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
											className="w-full !justify-between text-body"
										>
											<div className="flex items-center gap-2 min-w-0">
												<Sprite slot="icon" url={b.sprite_url} name={b.name} sprites={b.sprites} />
												<Typography component="span" className="truncate">{b.name || b.species_id}</Typography>
												{b.original_trainer && <Tag>{b.original_trainer}</Tag>}
											</div>
											<Typography component="span" className="text-meta tabular-nums text-[var(--text-subtle)] shrink-0">HP {b.current_hp}/{b.max_hp}</Typography>
										</Button>
									))}
								{switchOptions.length === 0 && (
										<Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">No benched teammates available.</Typography>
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
							<Typography component="p" className="py-2 text-body text-[var(--text-subtle)]">A wild Pokémon has no Bag.</Typography>
						)
					)}
				</>
			)}
		</Card>
	);
}
