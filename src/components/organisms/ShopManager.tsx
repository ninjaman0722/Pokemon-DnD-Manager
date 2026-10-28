import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Store, Search } from 'lucide-react';
import { useFirebaseCollection } from '../../hooks/useFirebaseCollection';
import { createShop, deleteShop, removeShopItem, stockShopItem, updateShop } from '../../firebase/shops';
import { fetchItemCost, fetchItemData, fetchItemList } from '../../utils/pokeApi/items';
import { CAMPAIGN_SHOP_ID, defaultShopPrice, plainItem, stockOf, type BagSettings, type Shop, type ShopEntry } from '../../utils/bagMoney';
import { rankedMatches } from '../../utils/search';
import { displayName } from '../../utils/slug';
import { showAlert, showConfirm, showPrompt } from '../../store/zustand/useDialogStore';
import { Typography } from '../atoms/Typography';
import { Button } from '../atoms/Button';
import { Input } from '../atoms/Input';
import { NumberInput } from '../atoms/NumberInput';
import { Checkbox } from '../atoms/Checkbox';
import { Select } from '../atoms/Select';
import { Card } from '../atoms/Card';
import { ItemSprite } from '../atoms/ItemSprite';

interface Props {
  campaignId: string;
  settings: BagSettings;
  itemEconomics?: Record<string, { cost?: unknown }>;
}

/** One stocked item: price and stock save on blur (stock unticked = unlimited). */
const StockRow: React.FC<{ campaignId: string; shopId: string; itemId: string; entry: ShopEntry; stock: number | null }> = ({ campaignId, shopId, itemId, entry, stock }) => {
  const [price, setPrice] = useState(entry.price);
  const [count, setCount] = useState(stock ?? 10);
  useEffect(() => setPrice(entry.price), [entry.price]);
  useEffect(() => { if (stock !== null) setCount(stock); }, [stock]);
  const save = (nextPrice: number, nextStock: number | null) => stockShopItem(campaignId, shopId, itemId, { ...entry, price: nextPrice }, nextStock);
  const name = displayName(String(entry.item?.name || itemId));
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 border-b border-[var(--border-subtle)] last:border-b-0" data-testid="shop-stock-row">
      <ItemSprite id={itemId} name={name} url={entry.item?.sprite_url as string | undefined} size="md" />
      <Typography component="span" className="flex-1 min-w-0 text-body text-[var(--text-core)] truncate">{name}</Typography>
      <Button variant="ghost" aria-label={`Remove ${name}`} onClick={() => removeShopItem(campaignId, shopId, itemId)} className="w-11 min-w-11 p-0">
        <Trash2 size={16} />
      </Button>
      <div className="basis-full flex flex-wrap items-center gap-2 pl-8">
      <Typography component="span" className="text-meta text-[var(--text-subtle)]">Price ₽</Typography>
      <div className="w-24">
        <NumberInput aria-label={`${name} price`} min={0} max={9999999} value={price} onChange={setPrice}
          onBlur={() => { if (price !== entry.price) save(price, stock); }} className="tabular-nums" />
      </div>
      <div className="flex items-center">
        <Checkbox id={`lim-${shopId}-${itemId}`} checked={stock !== null} onChange={(e) => save(price, e.target.checked ? count : null)} />
        <label htmlFor={`lim-${shopId}-${itemId}`} className="text-meta text-[var(--text-subtle)] cursor-pointer select-none pr-1">Limited</label>
      </div>
      {stock !== null && (
        <div className="w-20">
          <NumberInput aria-label={`${name} stock`} min={0} max={9999} value={count} onChange={setCount}
            onBlur={() => { if (count !== stock) save(price, count); }} className="tabular-nums" />
        </div>
      )}
      </div>
    </li>
  );
};

/** DM: stock shops (official and homebrew items), set prices and stock, open and close them. */
export const ShopManager: React.FC<Props> = ({ campaignId, settings, itemEconomics }) => {
  const { data: shops, loading } = useFirebaseCollection<Shop>(campaignId ? `campaigns/${campaignId}/shops` : 'campaigns/_none_/shops');
  const sorted = useMemo(() => [...shops].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)), [shops]);
  const usable = settings.shop_scope === 'location' ? sorted : sorted.filter(s => s.id === CAMPAIGN_SHOP_ID);
  const [shopId, setShopId] = useState<string | null>(null);
  const shop = usable.find(s => s.id === shopId) || usable[0] || null;

  const [itemList, setItemList] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { fetchItemList(2000, campaignId).then(setItemList).catch(() => setItemList([])); }, [campaignId]);
  const matches = search.trim() ? rankedMatches(itemList, search.toLowerCase().replace(/\s/g, '-'), id => displayName(id).toLowerCase().replace(/\s/g, '-')).slice(0, 8) : [];

  // Campaign scope: the one shop exists from the first visit
  useEffect(() => {
    if (!loading && campaignId && settings.shop_scope === 'campaign' && !shops.some(s => s.id === CAMPAIGN_SHOP_ID)) {
      createShop(campaignId, 'Poké Mart', CAMPAIGN_SHOP_ID).catch(console.error);
    }
  }, [loading, campaignId, settings.shop_scope, shops]);

  const newShop = async () => {
    const name = await showPrompt('New shop', 'Shop name, e.g. Celadon Dept. Store');
    if (!name?.trim()) return;
    setShopId(await createShop(campaignId, name.trim()));
  };

  const removeShop = async (s: Shop) => {
    if (!await showConfirm(`Delete ${s.name} and its stock?`, { title: 'Delete shop', isDangerous: true })) return;
    await deleteShop(campaignId, s.id);
    setShopId(null);
  };

  const addItem = async (itemId: string) => {
    if (!shop) return;
    setAdding(true);
    try {
      const data = await fetchItemData(itemId, campaignId);
      const price = defaultShopPrice(itemId, itemEconomics, await fetchItemCost(itemId));
      await stockShopItem(campaignId, shop.id, itemId, { price, item: plainItem({ ...data, id: itemId, quantity: 1 }) }, null);
      setSearch('');
    } catch {
      showAlert('That item could not be loaded.', 'Not added');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="shop-manager">
      {settings.shop_scope === 'location' && (
        <div className="flex flex-wrap items-center gap-2">
          {usable.length > 0 && (
            <div className="flex-1 min-w-48">
              <Select aria-label="Shop" value={shop?.id || ''} onChange={(e) => setShopId(e.target.value)}>
                {usable.map(s => <option key={s.id} value={s.id}>{s.name}{s.open ? '' : ' (closed)'}</option>)}
              </Select>
            </div>
          )}
          <Button variant="action" onClick={newShop}><Plus size={16} /> New shop</Button>
        </div>
      )}

      {!shop ? (
        <Card variant="dashed" padding="md" className="flex items-center gap-2">
          <Store size={18} className="text-[var(--text-subtle)]" aria-hidden="true" />
          <Typography component="p" className="text-body text-[var(--text-subtle)]">{loading ? 'Loading shops…' : 'No shops yet. Make one for each place the party can shop.'}</Typography>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Typography component="h3" className="text-card text-[var(--text-core)] flex-1">{shop.name}</Typography>
            <div className="flex items-center bg-[var(--bg-surface)] px-2 rounded-control border border-[var(--border-subtle)]">
              <Checkbox id={`open-${shop.id}`} checked={shop.open} onChange={(e) => updateShop(campaignId, shop.id, { open: e.target.checked })} />
              <label htmlFor={`open-${shop.id}`} className="py-3 pr-1 text-body text-[var(--text-core)] cursor-pointer select-none">Open to players</label>
            </div>
            {settings.shop_scope === 'location' && (
              <Button variant="ghost" aria-label={`Delete ${shop.name}`} onClick={() => removeShop(shop)} className="w-11 min-w-11 p-0"><Trash2 size={16} /></Button>
            )}
          </div>
          {settings.bag_mode !== 'shop' && (
            <Typography component="p" className="text-meta text-[var(--text-subtle)]">Players use shops when the campaign's Bag & money mode is Shop (Campaign Settings).</Typography>
          )}

          {Object.keys(shop.items || {}).length === 0 ? (
            <Typography component="p" className="text-body text-[var(--text-subtle)]">Nothing in stock yet. Add items below.</Typography>
          ) : (
            <ul>
              {Object.entries(shop.items).sort(([a], [b]) => displayName(a).localeCompare(displayName(b))).map(([id, entry]) => (
                <StockRow key={id} campaignId={campaignId} shopId={shop.id} itemId={id} entry={entry} stock={stockOf(shop, id)} />
              ))}
            </ul>
          )}

          <div className="relative">
            <Input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Add an item to the shop…" startIcon={<Search size={16} />} disabled={adding} aria-label="Add an item to the shop" />
            {matches.length > 0 && (
              <ul className="mt-1 rounded-card border border-[var(--border-subtle)] bg-[var(--bg-panel)] max-h-60 overflow-y-auto custom-scrollbar">
                {matches.map(id => (
                  <li key={id}>
                    <Button variant="ghost" fullWidth className="!justify-between rounded-none" disabled={adding} onClick={() => addItem(id)}>
                      <Typography component="span" className="text-body text-[var(--text-core)]">{displayName(id)}</Typography>
                      <Plus size={16} />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
};
