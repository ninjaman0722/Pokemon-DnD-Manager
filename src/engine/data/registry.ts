// Engine registries (AbilityMechanics, ItemMechanics, StatusMechanics, the field registries, MoveMechanics,
// TypeEffectiveness, TrainerSkillMechanics...) are wrapped by `campaignRegistry`:
// - a lookup works with any spelling of a name: the stored slug ("thorn-orb"), the display name ("Thorn Orb"), the
//   lowercased name ("thorn orb") or an underscore id ("thorn_orb") all find the same entry (`registryKey`).
//   This is the ONE place spellings are folded (IDS_PLAN 3b). Stored references are ids since campaign data_version 5
//   and are compared exactly everywhere else (fetchers, buildCombatants). The fold stays here for the engine's own
//   runtime names, which are not stored references: hand-written registries keyed 'sunny day' / 'laser focus', status
//   and field engine names ('Stealth Rock', 'trick room'), and move names the engine passes around ('Snore').
// - official entries are never changed. Anything written (useHomebrewSync's campaign entries, a test's fixture) goes
//   into an overlay that is read first, and deleting it brings the official entry back (Kendon: overrides are
//   campaign-scoped and partial, TARGET.md Decisions 1).

/** The one registry key: "Thorn Orb", "thorn orb", "thorn_orb", "thorn-orb" -> "thorn-orb"; "King's Rock" -> "kings-rock". */
export const registryKey = (name: unknown): string =>
  String(name ?? '').toLowerCase().trim().replace(/['’.]/g, '').replace(/[\s_]+/g, '-');

const officialOf = new WeakMap<object, (k: string) => unknown>();

/** The official entry under a registry key, ignoring campaign overrides (undefined when there is none). */
export const officialEntry = <T>(registry: Record<string, T>, key: string): T | undefined =>
  officialOf.get(registry)?.(key) as T | undefined;

/** Wraps a registry's official entries with a campaign overlay; every read and write goes through `registryKey`. */
export function campaignRegistry<T>(official: Record<string, T>): Record<string, T> {
  const overlay = new Map<string, T>();
  let index: Map<string, string> | undefined; // registryKey -> official key (official entries don't change)
  const officialKey = (k: string): string | undefined => {
    if (Object.hasOwn(official, k)) return k;
    if (!index) {
      index = new Map();
      for (const key of Object.keys(official)) if (!index.has(registryKey(key))) index.set(registryKey(key), key);
    }
    return index.get(registryKey(k));
  };
  const overlaid = (k: string): boolean => overlay.size > 0 && overlay.has(registryKey(k));
  const descriptor = (value: T): PropertyDescriptor => ({ value, writable: true, enumerable: true, configurable: true });

  const proxy = new Proxy(official, {
    get(t, k, r) {
      if (typeof k !== 'string') return Reflect.get(t, k, r);
      if (overlaid(k)) return overlay.get(registryKey(k));
      const key = officialKey(k);
      return key !== undefined ? t[key] : Reflect.get(t, k, r);
    },
    has(t, k) {
      return typeof k === 'string' && (overlaid(k) || officialKey(k) !== undefined) ? true : Reflect.has(t, k);
    },
    set(_t, k, v) {
      if (typeof k !== 'string') return false;
      overlay.set(registryKey(k), v);
      return true;
    },
    deleteProperty(_t, k) {
      if (typeof k === 'string') overlay.delete(registryKey(k));
      return true;
    },
    ownKeys(t) {
      const keys = Reflect.ownKeys(t);
      for (const k of overlay.keys()) if (officialKey(k) === undefined) keys.push(k);
      return keys;
    },
    getOwnPropertyDescriptor(t, k) {
      if (typeof k !== 'string') return Reflect.getOwnPropertyDescriptor(t, k);
      if (overlaid(k)) return descriptor(overlay.get(registryKey(k)) as T);
      const key = officialKey(k);
      return key !== undefined ? descriptor(t[key]) : undefined;
    },
  });
  officialOf.set(proxy, (k: string) => { const key = officialKey(k); return key !== undefined ? official[key] : undefined; });
  return proxy;
}
