import { useCallback, useEffect, useState } from 'react';
import { saveCustom, getCustomList, deleteCustom } from '../firebase/db';
import { showAlert, showConfirm } from '../store/zustand/useDialogStore';
import { slugify } from '../utils/slug';

type CustomKind = Parameters<typeof saveCustom>[1];


export interface HomebrewWorkspaceOptions<T> {
  campaignId: string;
  kind: CustomKind;
  /** Singular noun for messages, e.g. "item". */
  noun: string;
  /** PokeAPI endpoint used to clone an official entry, e.g. "item"; none: clones come from `offline` (engine data). */
  apiEndpoint?: string;
  blank: T;
  /** Turns a stored / cloned record into a full draft. */
  normalize: (raw: any) => T;
  /** Builds a clone from a PokeAPI response. */
  fromApi: (data: any, slug: string) => any;
  /** Builds a clone when PokeAPI is unreachable. */
  offline: (slug: string) => any;
  /** Final shape written to Firestore; return a string to block the save with that message. */
  prepareSave?: (draft: T) => any;
}

/** State and actions shared by the homebrew editors (Item / Move / Ability / Type Forge, Environment Forge, Condition Clinic, Trainer Skill Tree). */
export function useHomebrewWorkspace<T extends { id: string; name: string }>(opts: HomebrewWorkspaceOptions<T>) {
  const { campaignId, kind, noun, apiEndpoint, blank, normalize, fromApi, offline, prepareSave } = opts;
  const [draft, setDraft] = useState<T>(blank);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [customList, setCustomList] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isFetchingBase, setIsFetchingBase] = useState(false);

  const refresh = useCallback(async () => {
    if (!campaignId) return;
    setIsLoadingList(true);
    try {
      setCustomList(await getCustomList(campaignId, kind));
    } catch (err) {
      console.error(`Failed to load custom ${kind}`, err);
    } finally {
      setIsLoadingList(false);
    }
  }, [campaignId, kind]);

  useEffect(() => { refresh(); }, [refresh]);

  const load = (raw: any, existing = true) => {
    setDraft(normalize(raw));
    setIsEditingExisting(existing);
  };

  const startNew = () => {
    setDraft(blank);
    setIsEditingExisting(false);
  };

  const loadBase = async (slug: string) => {
    if (!slug.trim()) return;
    if (!apiEndpoint) {
      load(offline(slug), false);
      return;
    }
    setIsFetchingBase(true);
    try {
      const response = await fetch(`https://pokeapi.co/api/v2/${apiEndpoint}/${slugify(slug)}`);
      if (!response.ok) throw new Error(`${noun} not found`);
      load(fromApi(await response.json(), slugify(slug)), false);
    } catch {
      load(offline(slug), false);
    } finally {
      setIsFetchingBase(false);
    }
  };

  const duplicate = () => {
    const name = `${draft.name} (Copy)`;
    setDraft({ ...draft, name, id: `${draft.id}-copy` });
    setIsEditingExisting(false);
    showAlert(`Duplicated as draft copy: "${name}". Change details, then click Save to save it to your campaign.`, 'Duplicated');
  };

  const save = async () => {
    if (!campaignId) {
      showAlert('No campaign context. Please enter the homebrew engine from within a campaign.', 'Error');
      return;
    }
    const data = prepareSave ? prepareSave(draft) : draft;
    if (typeof data === 'string') {
      showAlert(data, 'Validation Error');
      return;
    }
    try {
      await saveCustom(campaignId, kind, data);
      showAlert(`Saved ${noun} "${data.name}" to the campaign.`, 'Saved');
      refresh();
    } catch (error) {
      console.error(error);
      showAlert(`Failed to save ${noun}. See console.`, 'Error');
    }
  };

  const remove = async (docId: string, name: string) => {
    if (!campaignId) return;
    if (!await showConfirm(`Delete ${noun} "${name}"? This cannot be undone.`, { title: `Delete ${noun}`, confirmText: 'Delete', isDangerous: true })) return;
    try {
      await deleteCustom(campaignId, kind, docId);
      refresh();
      if (draft.id === docId) startNew();
    } catch (error) {
      console.error(error);
      showAlert(`Failed to delete ${noun}.`, 'Error');
    }
  };

  return { draft, setDraft, isEditingExisting, customList, isLoadingList, isFetchingBase, load, startNew, loadBase, duplicate, save, remove };
}

export type HomebrewWorkspaceState<T extends { id: string; name: string }> = ReturnType<typeof useHomebrewWorkspace<T>>;
