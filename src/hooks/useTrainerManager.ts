import { useState, useMemo } from 'react';
import { useFirebaseCollection } from './useFirebaseCollection';
import { useFirebaseSync } from './useFirebaseSync';
import type { TrainerCategory, Trainer, PokemonInstance, Campaign } from '../schema';
import { DEFAULT_TIME_OPTIONS, DEFAULT_WEATHER_OPTIONS } from '../constants/trainer';
import { createTrainerCategory, deleteTrainerCategory, createTrainer, deleteTrainer, updateTrainer, updateCampaign } from '../firebase/db';

export const useTrainerManager = (campaignId: string) => {
  const [selectedTrainerId, setSelectedTrainerId] = useState<string | null>(null);
  const [rosterView, setRosterView] = useState<'ROSTER' | 'BOX' | 'BAG'>('ROSTER');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingPokemonId, setEditingPokemonId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', role: '', money: 0, user_id: '' });
  const [promptModal, setPromptModal] = useState<{ isOpen: boolean, title: string, placeholder: string, onSubmit: (val: string) => void } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean, title?: string, message: string, onConfirm: () => void, isDangerous?: boolean } | null>(null);
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean, title?: string, message: string } | null>(null);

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
    if (!campaignId) return setAlertModal({ isOpen: true, title: "Error", message: "No campaign ID found." });
    setPromptModal({
      isOpen: true,
      title: "New Category",
      placeholder: "Enter new category name...",
      onSubmit: async (name: string) => {
        if (name?.trim()) {
          try {
            await createTrainerCategory(name.trim(), campaignId);
          } catch (err) {
            console.error("Failed to create trainer category:", err);
            setAlertModal({ isOpen: true, title: "Error", message: "Failed to create category. Check console." });
          }
        }
      }
    });
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Category",
      message: `Delete category "${name}"? All trainers must be reassigned or deleted first.`,
      isDangerous: true,
      onConfirm: async () => {
        await deleteTrainerCategory(id);
      }
    });
  };

  const handleNewTrainer = async (categoryId: string) => {
    if (!campaignId) return setAlertModal({ isOpen: true, title: "Error", message: "No campaign ID found." });
    setPromptModal({
      isOpen: true,
      title: "New Trainer",
      placeholder: "Enter new trainer name...",
      onSubmit: async (name: string) => {
        if (name?.trim()) {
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
            setAlertModal({ isOpen: true, title: "Error", message: "Failed to create trainer. Check console." });
          }
        }
      }
    });
  };

  const handleDeleteTrainer = async (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      title: "Delete Trainer",
      message: `Delete trainer "${name}"?`,
      isDangerous: true,
      onConfirm: async () => {
        await deleteTrainer(id);
        if (selectedTrainerId === id) setSelectedTrainerId(null);
      }
    });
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
    handleUpdateCampaignPermissions,
    promptModal,
    setPromptModal,
    confirmModal,
    setConfirmModal,
    alertModal,
    setAlertModal
  };
};
