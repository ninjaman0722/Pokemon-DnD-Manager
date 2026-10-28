import React, { useEffect, useMemo, useState } from 'react';
import { Store, ShoppingCart, Coins } from 'lucide-react';
import { useFirebaseCollection } from '../../hooks/useFirebaseCollection';
import { buyFromShop, sellToShop } from '../../firebase/shops';
import type { BagActor } from '../../firebase/bagLog';
import { fetchItemCost } from '../../utils/pokeApi/items';
import { defaultShopPrice, sellPriceOf, stockOf, visibleShops, type BagItem, type BagSettings, type Shop } from '../../utils/bagMoney';
import { displayName } from '../../utils/slug';
import { showAlert } from '../../store/zustand/useDialogStore';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { NumberInput } from '../atoms/NumberInput';
import { Select } from '../atoms/Select';
import { Card } from '../atoms/Card';
import { Tag } from '../atoms/Tag';
import { ItemSprite } from '../atoms/ItemSprite';
import { SectionHeader } from '../molecules/PageHeader';

interface Props {
  campaignId: string;
  trainer: { id: string; money?: number; inventory?: Record<string, BagItem> };
  settings: BagSettings;
  actor: BagActor;
  itemEconomics?: Record<string, { cost?: unknown }>;
}

const Row: React.FC<{ id: string; item: Partial<BagItem>; meta: React.ReactNode; max: number; action: string; onGo: (qty: number) => Promise<void> }> = ({ id, item, meta, max, action, onGo }) => {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const name = displayName(String(item.name || id));
  return (
    <li className="flex flex-wrap items-center gap-2 py-2 border-b border-[var(--border-subtle)] last:border-b-0" data-testid={`shop-${action.toLowerCase()}-row`}>
      <ItemSprite id={id} name={name} url={item.sprite_url as string | undefined} size="md" />
      <div className="flex-1 min-w-32">
        <Typography component="span" className="block text-body text-[var(--text-core)]">{name}</Typography>
        <Typography component="span" className="block text-meta tabular-nums text-[var(--text-subtle)]">{meta}</Typography>
      </div>
      <div className="w-20">
        <NumberInput aria-label={`${name} quantity to ${action.toLowerCase()}`} min={1} max={Math.max(1, max)} value={qty} onChange={(v) => setQty(v || 1)} className="tabular-nums text-center" />
      </div>
      <Button variant={action === 'Buy' ? 'primary' : 'action'} size="sm" disabled={busy || max < 1} aria-label={`${action} ${name}`}
        onClick={async () => { setBusy(true); try { await onGo(qty); setQty(1); } finally { setBusy(false); } }}>
        {action}
      </Button>
    </li>
  );
};

/** Player: the open shops; Buy (money down, item in, stock down) and Sell (at sell_percent of the price), each logged. */
export const ShopView: React.FC<Props> = ({ campaignId, trainer, settings, actor, itemEconomics }) => {
  const { data: shops } = useFirebaseCollection<Shop>(campaignId ? `campaigns/${campaignId}/shops` : 'campaigns/_none_/shops');
  const open = useMemo(() => visibleShops(shops, settings), [shops, settings]);
  const [shopId, setShopId] = useState<string | null>(null);
  const shop = open.find(s => s.id === shopId) || open[0] || null;
  const money = Number(trainer.money) || 0;
  const bag = Object.entries(trainer.inventory || {});

  // Sell prices for bag items the shop doesn't stock: the campaign price, then PokéAPI's cost
  const [costs, setCosts] = useState<Record<string, number | undefined>>({});
  const bagIds = bag.map(([id]) => id).join(',');
  useEffect(() => {
    let alive = true;
    Promise.all(bagIds.split(',').filter(Boolean).map(async id => [id, await fetchItemCost(id)] as const))
      .then(rows => { if (alive) setCosts(Object.fromEntries(rows)); });
    return () => { alive = false; };
  }, [bagIds]);
  const priceOf = (id: string) => shop?.items?.[id]?.price ?? defaultShopPrice(id, itemEconomics, costs[id]);

  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { await showAlert(e instanceof Error ? e.message : 'That didn’t go through.', 'Not done'); }
  };

  if (!shop) {
    return (
      <Card variant="dashed" padding="md" className="flex items-center gap-2">
        <Store size={18} className="text-[var(--text-subtle)]" aria-hidden="true" />
        <Typography component="p" className="text-body text-[var(--text-subtle)]">No shop is open right now. Your DM opens shops.</Typography>
      </Card>
    );
  }

  const stocked = Object.entries(shop.items || {}).sort(([a], [b]) => displayName(a).localeCompare(displayName(b)));
  return (
    <div className="flex flex-col gap-4" data-testid="shop-view">
      <div className="flex flex-wrap items-center gap-2">
        {open.length > 1 ? (
          <div className="flex-1 min-w-48">
            <Select aria-label="Shop" value={shop.id} onChange={(e) => setShopId(e.target.value)}>
              {open.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
        ) : (
          <Typography component="h2" className="flex-1 text-section text-[var(--text-core)]">{shop.name}</Typography>
        )}
        <Tag className="tabular-nums"><Coins size={14} aria-hidden="true" /> ₽ {money.toLocaleString()}</Tag>
      </div>

      <section aria-label="Buy">
        <SectionHeader as="h3" title={<Typography component="span" className="inline-flex items-center gap-2"><ShoppingCart size={16} aria-hidden="true" /> Buy</Typography>} count={stocked.length} />
        {stocked.length === 0 ? (
          <Typography component="p" className="text-body text-[var(--text-subtle)]">Nothing for sale yet.</Typography>
        ) : (
          <ul>
            {stocked.map(([id, entry]) => {
              const stock = stockOf(shop, id);
              const affordable = entry.price > 0 ? Math.floor(money / entry.price) : 999;
              const max = Math.min(stock ?? 999, affordable);
              return (
                <Row key={id} id={id} item={entry.item} action="Buy" max={max}
                  meta={<>₽{entry.price.toLocaleString()} · {stock === null ? 'In stock' : stock === 0 ? 'Sold out' : `${stock} left`}</>}
                  onGo={(qty) => run(() => buyFromShop(campaignId, shop, trainer.id, id, qty, actor))} />
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Sell">
        <SectionHeader as="h3" title="Sell" count={bag.length} />
        <Typography component="p" className="text-meta text-[var(--text-subtle)] -mt-2 mb-2">This shop pays {settings.sell_percent}% of the price.</Typography>
        {bag.length === 0 ? (
          <Typography component="p" className="text-body text-[var(--text-subtle)]">Your bag is empty.</Typography>
        ) : (
          <ul>
            {bag.sort(([a], [b]) => displayName(a).localeCompare(displayName(b))).map(([id, item]) => {
              const unit = sellPriceOf(priceOf(id), settings.sell_percent);
              return (
                <Row key={id} id={id} item={item} action="Sell" max={Number(item.quantity) || 0}
                  meta={<>₽{unit.toLocaleString()} each · {item.quantity} in bag</>}
                  onGo={(qty) => run(() => sellToShop(campaignId, shop, trainer.id, item, id, qty, unit, actor))} />
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
