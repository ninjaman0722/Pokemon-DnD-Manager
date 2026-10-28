// An in-memory stand-in for the modular Firestore SDK calls src/firebase/bagLog.ts makes (doc, collection,
// runTransaction, serverTimestamp). Transactions apply their writes only if the callback finishes, like Firestore.
export const store = new Map<string, any>();
let auto = 0;

type Ref = { path: string; id: string };

const setPath = (obj: any, dotted: string, value: unknown) => {
  const keys = dotted.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = (o[k] = o[k] ?? {});
  o[keys[keys.length - 1]] = value;
};

export const firestoreFake = {
  collection: (_db: unknown, ...parts: string[]) => ({ path: parts.join('/') }),
  doc: (base: any, ...parts: string[]): Ref => {
    if (base && typeof base.path === 'string' && parts.length === 0) {
      const id = `auto${++auto}`;
      return { path: `${base.path}/${id}`, id };
    }
    const path = (base && typeof base.path === 'string' ? [base.path, ...parts] : parts).join('/');
    return { path, id: path.split('/').pop()! };
  },
  serverTimestamp: () => 'SERVER_TS',
  runTransaction: async (_db: unknown, fn: (tx: any) => Promise<unknown>) => {
    const writes: (() => void)[] = [];
    const tx = {
      get: async (r: Ref) => ({ exists: () => store.has(r.path), data: () => (store.has(r.path) ? structuredClone(store.get(r.path)) : undefined) }),
      set: (r: Ref, d: any) => { writes.push(() => store.set(r.path, structuredClone(d))); },
      update: (r: Ref, d: Record<string, unknown>) => {
        writes.push(() => {
          if (!store.has(r.path)) throw new Error(`no document to update: ${r.path}`);
          const cur = structuredClone(store.get(r.path));
          for (const [k, v] of Object.entries(d)) setPath(cur, k, v);
          store.set(r.path, cur);
        });
      },
    };
    const out = await fn(tx);
    writes.forEach(w => w());
    return out;
  },
};

/** The bag_log entries in a campaign, oldest first. */
export const logEntries = (campaignId: string) =>
  [...store.entries()].filter(([k]) => k.startsWith(`campaigns/${campaignId}/bag_log/`)).map(([k, v]) => ({ id: k.split('/').pop()!, ...v }));
