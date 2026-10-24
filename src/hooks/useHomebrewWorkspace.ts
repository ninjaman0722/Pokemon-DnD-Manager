import { useCallback, useEffect, useState } from 'react';
import { saveCustom, getCustomList, deleteCustom, getReferenceSources } from '../firebase/db';
import { findReferences, deleteMessage } from '../utils/references';
import { showAlert, showConfirm } from '../store/zustand/useDialogStore';
import { slugify, isHomebrewId } from '../utils/slug';
import { registryKey } from '../engine/data/registry';

type CustomKind = Parameters<typeof saveCustom>[1];


interface HomebrewWorkspaceOptions<T> {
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

// Fields an override always stores: its id and label, and `type` (routes a Field doc to weather / terrain / room).
const OVERRIDE_KEEPS = ['id', 'name', 'type'];

/** An override of an official entry stores only the fields the DM changed (TARGET.md Decisions 1). */
export function overridePatch(data: Record<string, any>, base: Record<string, any>): Record<string, any> {
  return Object.fromEntries(Object.entries(data).filter(([k, v]) => OVERRIDE_KEEPS.includes(k) || JSON.stringify(v) !== JSON.stringify(base[k])));
}

/**
 * State and actions shared by the homebrew editors (the Move, Ability, Item, Type, Status, Field and Trainer Skill
 * editors). Ids (DOCS/homebrew/IDS_PLAN.md): a saved entry keeps its id, so a rename is just a new label. Loading an
 * official entry and saving it under the same name overrides it campaign-wide (only the changed fields); renaming it
 * first, or Duplicate, makes a new homebrew entry ('hb-' id).
 */
export function useHomebrewWorkspace<T extends { id: string; name: string }>(opts: HomebrewWorkspaceOptions<T>) {
  const { campaignId, kind, noun, apiEndpoint, blank, normalize, fromApi, offline, prepareSave } = opts;
  const [draft, setDraft] = useState<T>(blank);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [customList, setCustomList] = useState<any[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isFetchingBase, setIsFetchingBase] = useState(false);
  // The official entry the draft overrides or was loaded from (undefined: a homebrew entry)
  const [base, setBase] = useState<T | undefined>(undefined);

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

  /** The official entry `slug` as a draft: PokéAPI when this kind has an endpoint, else (or offline) the engine data. */
  const fetchBase = async (slug: string): Promise<T> => {
    try {
      const response = await fetch(`https://pokeapi.co/api/v2/${apiEndpoint}/${slugify(slug)}`);
      if (!response.ok) throw new Error(`${noun} not found`);
      return normalize(fromApi(await response.json(), slugify(slug)));
    } catch {
      return normalize(offline(slug));
    }
  };
  // Engine-data kinds (no endpoint) load synchronously
  const baseOf = (slug: string): T | Promise<T> => apiEndpoint ? fetchBase(slug) : normalize(offline(slug));

  const show = (official: T | undefined, value: T, existing: boolean) => {
    setBase(official);
    setDraft(value);
    setIsEditingExisting(existing);
  };

  /** Opens a saved entry. An override is shown over its official entry (it stores only the changed fields). */
  const load = async (raw: any, existing = true) => {
    if (!existing || !raw?.id || isHomebrewId(raw.id)) return show(undefined, normalize(raw), existing);
    const official = await baseOf(raw.id);
    show(official, normalize({ ...official, ...raw }), true);
  };

  const startNew = () => show(undefined, blank, false);

  const loadBase = async (slug: string) => {
    if (!slug.trim()) return;
    if (!apiEndpoint) return show(normalize(offline(slug)), normalize(offline(slug)), false);
    setIsFetchingBase(true);
    try {
      const official = await fetchBase(slug);
      show(official, official, false);
    } finally {
      setIsFetchingBase(false);
    }
  };

  const duplicate = () => {
    const name = `${draft.name} (Copy)`;
    setDraft({ ...draft, name, id: '' }); // a new homebrew entry: saveCustom gives it an 'hb-' id
    setBase(undefined);
    setIsEditingExisting(false);
    showAlert(`Duplicated as draft copy: "${name}". Change details, then click Save to save it to your campaign.`, 'Duplicated');
  };

  const save = async () => {
    if (!campaignId) {
      showAlert('No campaign context. Please enter the homebrew engine from within a campaign.', 'Error');
      return;
    }
    const prepared = prepareSave ? prepareSave(draft) : draft;
    if (typeof prepared === 'string') {
      showAlert(prepared, 'Validation Error');
      return;
    }
    // An official entry saved under its own name is an override; renamed before its first save, it is a new entry
    const overrides = base && (isEditingExisting || registryKey(prepared.name) === registryKey(base.name) || registryKey(prepared.name) === registryKey(base.id));
    const data = overrides
      ? overridePatch({ ...prepared, id: base.id }, (prepareSave && typeof prepareSave(base) !== 'string' ? prepareSave(base) : base) as Record<string, any>)
      : { ...prepared, id: isEditingExisting ? prepared.id : '' };
    try {
      const id = await saveCustom(campaignId, kind, data);
      setDraft({ ...draft, id });
      setIsEditingExisting(true);
      showAlert(overrides ? `Saved your campaign's version of ${noun} "${data.name}" (only the changed fields).` : `Saved ${noun} "${data.name}" to the campaign.`, 'Saved');
      refresh();
    } catch (error) {
      console.error(error);
      showAlert(`Failed to save ${noun}. See console.`, 'Error');
    }
  };

  const remove = async (docId: string, name: string) => {
    if (!campaignId) return;
    // "Used by" first (GAPS C2): what refers to this entry goes inert, so the DM decides knowing it
    const usedBy = findReferences(docId, await getReferenceSources(campaignId).catch(() => ({ custom: {}, pokemon: [], trainers: [] })));
    if (!await showConfirm(deleteMessage(noun, name, usedBy), { title: `Delete ${noun}`, confirmText: usedBy.length ? 'Delete anyway' : 'Delete', isDangerous: true })) return;
    try {
      await deleteCustom(campaignId, kind, docId);
      refresh();
      if (draft.id === docId) startNew();
    } catch (error) {
      console.error(error);
      showAlert(`Failed to delete ${noun}.`, 'Error');
    }
  };

  return { campaignId, draft, setDraft, isEditingExisting, isOverride: !!base, customList, isLoadingList, isFetchingBase, load, startNew, loadBase, duplicate, save, remove };
}

export type HomebrewWorkspaceState<T extends { id: string; name: string }> = ReturnType<typeof useHomebrewWorkspace<T>>;
