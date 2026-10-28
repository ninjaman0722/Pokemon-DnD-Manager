import React from 'react';
import { Typography } from '../atoms/Typography';
import { Select } from '../atoms/Select';
import { Checkbox } from '../atoms/Checkbox';
import { NumberInput } from '../atoms/NumberInput';
import { BAG_MODES, OVERSIGHT_MODES, type BagSettings } from '../../utils/bagMoney';

interface Props {
  value: BagSettings;
  onChange: (next: BagSettings) => void;
}

const row = 'flex items-center gap-1 bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]';

/** Campaign Settings > Bag & money (TARGET Decisions 11 and 19). Home saves the fields flat on the campaign. */
export const BagMoneySettings: React.FC<Props> = ({ value, onChange }) => {
  const set = <K extends keyof BagSettings>(key: K, v: BagSettings[K]) => onChange({ ...value, [key]: v });
  const mode = BAG_MODES.find(m => m.id === value.bag_mode);

  return (
    <div className="space-y-3" data-testid="bag-money-settings">
      <div>
        <label htmlFor="bagMode" className="text-meta text-[var(--text-subtle)] mb-1 block">Who changes bags and money</label>
        <Select id="bagMode" aria-label="Bag mode" value={value.bag_mode} onChange={(e) => set('bag_mode', e.target.value as BagSettings['bag_mode'])}>
          {BAG_MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </Select>
        {mode && <Typography component="p" className="text-meta text-[var(--text-subtle)] mt-1">{mode.help}</Typography>}
      </div>

      <div>
        <label htmlFor="openOversight" className="text-meta text-[var(--text-subtle)] mb-1 block">Player changes in Open mode</label>
        <Select id="openOversight" aria-label="Open-mode oversight" value={value.open_oversight} onChange={(e) => set('open_oversight', e.target.value as BagSettings['open_oversight'])}>
          {OVERSIGHT_MODES.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="shopScope" className="text-meta text-[var(--text-subtle)] mb-1 block">Shops</label>
          <Select id="shopScope" aria-label="Shop scope" value={value.shop_scope} onChange={(e) => set('shop_scope', e.target.value as BagSettings['shop_scope'])}>
            <option value="campaign">One campaign shop</option>
            <option value="location">Shops per location</option>
          </Select>
        </div>
        <div>
          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">Shops buy at (% of price)</Typography>
          <NumberInput aria-label="Sell percent" min={0} max={100} value={value.sell_percent} onChange={(v) => set('sell_percent', v)} className="tabular-nums" />
        </div>
        <div>
          <label htmlFor="prizeMoney" className="text-meta text-[var(--text-subtle)] mb-1 block">Prize money</label>
          <Select id="prizeMoney" aria-label="Prize money" value={value.prize_money} onChange={(e) => set('prize_money', e.target.value as BagSettings['prize_money'])}>
            <option value="formula">Game formula (editable)</option>
            <option value="manual">Amount per battle</option>
          </Select>
        </div>
        <div>
          <label htmlFor="startingMoney" className="text-meta text-[var(--text-subtle)] mb-1 block">Starting money</label>
          <Select id="startingMoney" aria-label="Starting money" value={value.starting_money} onChange={(e) => set('starting_money', e.target.value as BagSettings['starting_money'])}>
            <option value="campaign">Same for every player</option>
            <option value="per_trainer">Set per trainer</option>
          </Select>
        </div>
        <div>
          <Typography component="span" className="text-meta text-[var(--text-subtle)] mb-1 block">
            {value.starting_money === 'campaign' ? 'Starting amount (₽)' : 'Suggested amount (₽)'}
          </Typography>
          <NumberInput aria-label="Starting money amount" min={0} max={999999999} value={value.starting_money_amount} onChange={(v) => set('starting_money_amount', v)} className="tabular-nums" />
        </div>
      </div>

      <div className={row}>
        <Checkbox id="playerTrading" checked={value.player_trading} onChange={(e) => set('player_trading', e.target.checked)} />
        <label htmlFor="playerTrading" className="flex-1 py-3 text-body text-[var(--text-core)] cursor-pointer select-none">
          Players may give each other items and money
        </label>
      </div>
    </div>
  );
};
