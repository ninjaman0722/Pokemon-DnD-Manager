import { useState, useMemo } from 'react';
import { useFirebaseCollection } from './useFirebaseCollection';
import { useFirebaseSync } from './useFirebaseSync';
import type { TrainerCategory, Trainer, PokemonInstance, Campaign } from '../schema';
import { DEFAULT_TIME_OPTIONS, DEFAULT_WEATHER_OPTIONS } from '../constants/trainer';
import { showAlert, showConfirm, showPrompt } from '../store/zustand/useDialogStore';
import { createTrainerCategory, deleteTrainerCategory, createTrainer, deleteTrainer, updateTrainer, updateCampaign } from '../firebase/db';

export const useTrainerManager = (campaignId: string) => {
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(null);
  const [rosterView, setRosterView] = useState<'ROSTER' | 'BOX' | 'BAG'>('ROSTER');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingPokemonId, setEditingPokemonId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', role: '', money: 0, user_id: '' });

  const [timeOfDay, setTimeOfDay] = useState('day');
  const [weather, setWeather] = useState('clear');

  const { data: campaign } = useFirebaseSync<Campaign>('campaigns', campaignId);

  const { data: rawCategories, loading: catsLoading } = useFirebaseCollection<TrainerCategory>(
    'trainer_categories',
    undefined,
    campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );
  
  const { data: trainers, loading: trainersLoading } = useFirebaseCollection<Trainer>(
    'trainers',
    undefined,
    campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );
  
  const { data: pokemonInstances } = useFirebaseCollection<PokemonInstance>(
    'pokemon_instances',
    undefined,
    campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );

  // Fetch Homebrew Environments for custom weather
  // Assuming they will be stored in 'environments' collection
  const { data: homebrewEnvironments } = useFirebaseCollection<any>(
    'environments',
    undefined,
    campaignId ? { field: 'campaign_id', operator: '==', value: campaignId } : undefined
  );

  const displayCategories = useMemo(() => {
    const categories = [...rawCategories].sort((a, b) => a.order - b.order);
    const defaultCategory: TrainerCategory = { id: 'default', name: 'Players', isDefault: true, order: -1, campaign_id: campaignId };
    const hasDefault = categories.some(c => c.isDefault);
    return hasDefault ? categories : [defaultCategory, ...categories];
  }, [rawCategories, campaignId]);

  const selectedTrainer = useMemo(() => trainers.find(t => t.id === selectedTrainerId), [trainers, selectedTrainerId]);
  
  const trainerParty = useMemo(() => {
    return (selectedTrainer?.active_party || [])
      .map(id => pokemonInstances.find(p => p.id === id))
      .filter((p): p is PokemonInstance => p !== undefined);
  }, [selectedTrainer, pokemonInstances]);

  // Combine Default Weather with Custom Homebrew Weather
  const availableWeatherOptions = useMemo(() => {
    const customWeathers = homebrewEnvironments
      .filter(e => e.category === 'weather')
      .map(e => ({ value: e.id, label: e.name }));
    
    // Merge without duplicates (by value)
    const allWeathers = [...DEFAULT_WEATHER_OPTIONS];
    customWeathers.forEach(cw => {
      if (!allWeathers.some(aw => aw.value === cw.value)) {
        allWeathers.push(cw);
      }
    });
    return allWeathers;
  }, [homebrewEnvironments]);

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [categoryId]: prev[categoryId] === undefined ? false : !prev[categoryId] 
    }));
  };

  const handleNewCategory = async () => {
    if (!campaignId) return showAlert("No campaign ID found.", "Error");
    const name = await showPrompt("New Category", "Enter new category name...");
    if (!name?.trim()) return;
    try {
      await createTrainerCategory(name.trim(), campaignId);
    } catch (err) {
      console.error("Failed to create trainer category:", err);
      showAlert("Failed to create category. Check console.", "Error");
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (await showConfirm(`Delete category "${name}"? All trainers must be reassigned or deleted first.`, { title: "Delete Category", isDangerous: true })) {
      await deleteTrainerCategory(id);
    }
  };

  const handleNewTrainer = async (categoryId: string) => {
    if (!campaignId) return showAlert("No campaign ID found.", "Error");
    const name = await showPrompt("New Trainer", "Enter new trainer name...");
    if (!name?.trim()) return;
    try {
      const newTrainer: Omit<Trainer, 'id'> = {
        name: name.trim(),
        role: 'Trainer',
        categoryId,
        campaign_id: campaignId,
        is_dm: false,
        money: 0,
        inventory: {},
        active_party: [],
        pc_boxes: [{ boxID: crypto.randomUUID(), boxName: 'Box 1', pokemon: Array(30).fill(null) }],
        active_perks: []
      };
      const id = await createTrainer(newTrainer);
      if (id) setSelectedTrainerId(id);
    } catch (err) {
      console.error("Failed to create trainer:", err);
      showAlert("Failed to create trainer. Check console.", "Error");
    }
  };

  const handleDeleteTrainer = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    if (!await showConfirm(`Delete trainer "${name}"?`, { title: "Delete Trainer", isDangerous: true })) return;
    await deleteTrainer(id);
    if (selectedTrainerId === id) setSelectedTrainerId(null);
  };

  const handleUpdateCampaignPermissions = async (checked: boolean) => {
    if (!campaign) return;
    await updateCampaign(campaign.id, {
      permissions: { ...campaign.permissions, canOrganizeBox: checked }
    });
  };

  const handleSaveProfile = async () => {
    if (selectedTrainer && editForm.name.trim()) {
      await updateTrainer(selectedTrainer.id, {
        name: editForm.name.trim(),
        role: editForm.role.trim(),
        money: editForm.money,
        user_id: editForm.user_id.trim()
      });
      setIsEditingProfile(false);
    }
  };

  return {
    campaign,
    trainers,
    pokemonInstances,
    displayCategories,
    catsLoading,
    trainersLoading,
    
    selectedTrainerId,
    setSelectedTrainerId,
    selectedTrainer,
    trainerParty,
    
    rosterView,
    setRosterView,
    expandedCategories,
    toggleCategory,
    
    isEditingProfile,
    setIsEditingProfile,
    editForm,
    setEditForm,
    handleSaveProfile,
    
    isAddModalOpen,
    setIsAddModalOpen,
    editingPokemonId,
    setEditingPokemonId,
    
    timeOfDay,
    setTimeOfDay,
    weather,
    setWeather,
    availableWeatherOptions,
    DEFAULT_TIME_OPTIONS,
    
    handleNewCategory,
    handleDeleteCategory,
    handleNewTrainer,
    handleDeleteTrainer,
    handleUpdateCampaignPermissions
  };
};
