// Engine registries (AbilityMechanics, ItemMechanics, StatusMechanics, the field registries, MoveMechanics,
// TypeEffectiveness, TrainerSkillMechanics...) are wrapped by `campaignRegistry`, so a lookup works with any spelling
// of a name: the stored slug ("thorn-orb"), the display name ("Thorn Orb"), the lowercased name ("thorn orb") or an
// underscore id ("thorn_orb") all find the same entry. useHomebrewSync writes campaign entries under `registryKey`.

/** The one registry key: "Thorn Orb", "thorn orb", "thorn_orb", "thorn-orb" -> "thorn-orb"; "King's Rock" -> "kings-rock". */
export const registryKey = (name: unknown): string =>
  String(name ?? '').toLowerCase().trim().replace(/['’.]/g, '').replace(/[\s_]+/g, '-');

/** Wraps a registry object so every read and write goes through `registryKey`. */
export function campaignRegistry<T>(entries: Record<string, T>): Record<string, T> {
  let index: Map<string, string> | undefined; // registryKey -> the stored key
  const storedKey = (k: string): string | undefined => {
    if (Object.hasOwn(entries, k)) return k;
    if (!index) {
      index = new Map();
      for (const key of Object.keys(entries)) if (!index.has(registryKey(key))) index.set(registryKey(key), key);
    }
    const key = index.get(registryKey(k));
    return key !== undefined && Object.hasOwn(entries, key) ? key : undefined;
  };
  return new Proxy(entries, {
    get(t, k, r) {
      if (typeof k !== 'string') return Reflect.get(t, k, r);
      const key = storedKey(k);
      return key !== undefined ? t[key] : Reflect.get(t, k, r);
    },
    has(t, k) {
      return typeof k === 'string' && storedKey(k) !== undefined ? true : Reflect.has(t, k);
    },
    set(t, k, v) {
      if (typeof k !== 'string') return Reflect.set(t, k, v);
      const key = storedKey(k) ?? registryKey(k);
      t[key] = v;
      index?.set(registryKey(key), key);
      return true;
    },
    deleteProperty(t, k) {
      if (typeof k !== 'string') return Reflect.deleteProperty(t, k);
      const key = storedKey(k);
      if (key !== undefined) delete t[key];
      index = undefined;
      return true;
    },
    getOwnPropertyDescriptor(t, k) {
      if (typeof k !== 'string') return Reflect.getOwnPropertyDescriptor(t, k);
      const key = storedKey(k);
      return key !== undefined ? Reflect.getOwnPropertyDescriptor(t, key) : undefined;
    },
  });
}
