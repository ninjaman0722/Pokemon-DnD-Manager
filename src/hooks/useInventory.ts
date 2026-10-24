import { useState, useEffect, useMemo } from 'react';
import { fetchItemList, fetchItemData, fetchItemCategories, fetchItemPockets } from '../utils/pokeApi/items';
import { fetchMoveData } from '../utils/pokeApi/moves';
import { fetchPokemonLearnset } from '../utils/pokeApi/pokemon';
import { TM_DICTIONARY } from '../constants/tms';
import type { InventoryItem, PokemonInstance, Trainer } from '../schema';
import { rankedMatches } from '../utils/search';
import { displayName } from '../utils/slug';

export const useInventory = (
  trainer: Trainer,
  partyPokemon: PokemonInstance[],
  onUpdateInventory: (inventory: Record<string, InventoryItem>) => void
) => {
  const [activePocket, setActivePocket] = useState('Search');
  const [pockets, setPockets] = useState<string[]>(['Search', 'Other']);
  const [categoryToPocket, setCategoryToPocket] = useState<Record<string, string>>({});
  
  const [itemList, setItemList] = useState<string[]>([]);
  const [isFetchingList, setIsFetchingList] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [tabSearchTerm, setTabSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'qty-asc' | 'qty-desc'>('name-asc');
  
  const [quantityToAdd, setQuantityToAdd] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [usingItemKey, setUsingItemKey] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<'USE' | 'GIVE' | null>(null);
  const [tmCompatibility, setTmCompatibility] = useState<Record<string, boolean>>({});
  const [evaluatingTm, setEvaluatingTm] = useState(false);

  // Initialization: fetch pockets, categories, and item list
  useEffect(() => {
    let mounted = true;
    setIsFetchingList(true);

    Promise.all([
      fetchItemPockets(),
      fetchItemCategories(),
      fetchItemList(2000, trainer.campaign_id) // the campaign's homebrew items too (UI_AUDIT #3)
    ]).then(([fetchedPockets, categories, list]) => {
      if (!mounted) return;
      
      const formattedPockets = ['Search', ...fetchedPockets.map((p: string) => p.replace(/-/g, ' ')), 'Other'];
      setPockets(formattedPockets.filter((item: string, pos: number) => formattedPockets.indexOf(item) === pos)); // unique
      
      const categoryMap: Record<string, string> = {};
      categories.forEach(c => {
        categoryMap[c.name] = c.pocket.replace(/-/g, ' ');
      });
      setCategoryToPocket(categoryMap);

      const tmList = TM_DICTIONARY.map((m) => `tm-${m}`);
      setItemList([...list, ...tmList]);
      
      setIsFetchingList(false);
    }).catch(err => {
      console.error(err);
      if (!mounted) return;
      setError('Failed to load Item database.');
      setIsFetchingList(false);
    });

    return () => { mounted = false; };
  }, [trainer.campaign_id]);

  const inventory = trainer.inventory || {};

  const getPocketFromCategory = (category: string) => {
    if (!category) return 'Other';
    const pocket = categoryToPocket[category];
    return pocket || 'Other';
  };

  const inventoryItems = useMemo(() => {
    let items = Object.values(inventory);

    if (activePocket !== 'Search') {
      items = items.filter(
        (item) => getPocketFromCategory(item.category) === activePocket.toLowerCase() || getPocketFromCategory(item.category) === activePocket
      );
    }

    if (tabSearchTerm.trim()) {
      const lowerSearch = tabSearchTerm.toLowerCase();
      items = items.filter((item) =>
        item.name.toLowerCase().includes(lowerSearch)
      );
    }

    items.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
      if (sortBy === 'qty-asc') return a.quantity - b.quantity;
      if (sortBy === 'qty-desc') return b.quantity - a.quantity;
      return 0;
    });

    return items;
  }, [inventory, activePocket, tabSearchTerm, sortBy, categoryToPocket]);

  const handleAddItem = async (itemName: string) => {
    setIsAdding(true);
    setError(null);
    try {
      const itemKey = itemName; // an id from the item list (official slug or homebrew 'hb-…')
      const existing = inventory[itemKey];

      if (existing) {
        onUpdateInventory({
          ...inventory,
          [itemKey]: {
            ...existing,
            quantity: existing.quantity + quantityToAdd,
          },
        });
      } else {
        if (itemKey.startsWith('tm-')) {
          const moveKey = itemKey.replace('tm-', '');
          const moveData = await fetchMoveData(moveKey, trainer.campaign_id);
          onUpdateInventory({
            ...inventory,
            [itemKey]: {
              id: itemKey,
              name: `TM - ${moveData.name}`,
              quantity: quantityToAdd,
              category: 'machines', // map to machines pocket
              sprite_url:
                `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/tm-normal.png`,
              effect_text: `Teaches the move ${moveData.name}. ${moveData.effect_text}`,
            },
          });
        } else {
          const itemData = await fetchItemData(itemKey, trainer.campaign_id);
          onUpdateInventory({
            ...inventory,
            [itemKey]: {
              ...itemData,
              quantity: quantityToAdd,
            },
          });
        }
      }
      setSearchTerm('');
      setQuantityToAdd(1);
    } catch (err: any) {
      setError(err.message || 'Failed to add Item');
    } finally {
      setIsAdding(false);
    }
  };

  const handleActionClick = async (itemKey: string, action: 'USE' | 'GIVE') => {
    setUsingItemKey(itemKey);
    setActiveAction(action);

    if (action === 'USE') {
      const item = inventory[itemKey];
      const isTm = ['tm', 'tr', 'hm', 'machines'].includes(item.category);
      if (isTm) {
        setEvaluatingTm(true);
        const moveName = itemKey.replace('tm-', '');
        const compatibility: Record<string, boolean> = {};
        for (const p of partyPokemon) {
          const learnset = await fetchPokemonLearnset(p.species_id || p.name, trainer.campaign_id);
          compatibility[p.id] = learnset.machine.includes(moveName);
        }
        setTmCompatibility(compatibility);
        setEvaluatingTm(false);
      }
    }
  };

  const handleQuantityChange = (itemKey: string, newQuantity: number) => {
    const newInventory = { ...inventory };

    if (newQuantity <= 0) {
      delete newInventory[itemKey];
    } else {
      newInventory[itemKey] = {
        ...newInventory[itemKey],
        quantity: newQuantity,
      };
    }
    onUpdateInventory(newInventory);
  };

  const filteredSearchList = rankedMatches(itemList, searchTerm.toLowerCase().replace(/\s/g, '-'), id => displayName(id).toLowerCase().replace(/\s/g, '-')).slice(0, 10);

  const resetAction = () => {
    setUsingItemKey(null);
    setActiveAction(null);
  };

  return {
    // State
    pockets,
    activePocket,
    setActivePocket,
    tabSearchTerm,
    setTabSearchTerm,
    sortBy,
    setSortBy,
    searchTerm,
    setSearchTerm,
    quantityToAdd,
    setQuantityToAdd,
    isAdding,
    isFetchingList,
    error,
    usingItemKey,
    activeAction,
    evaluatingTm,
    tmCompatibility,
    
    // Derived
    inventory,
    inventoryItems,
    filteredSearchList,
    
    // Actions
    handleAddItem,
    handleActionClick,
    handleQuantityChange,
    resetAction
  };
};
