# Homebrew Engine & Battle Mechanics Developer Guide

This guide details how the **Pokemon DnD Manager** implements battle engine mechanics, how official PokéAPI data integrates with DM-created Homebrew content, and how our visual rule interpreter parses complex scripts. 

Refer to this guide when adding new Abilities, Items, Weather effects, Field Hazards, or Move structures.

---

## 🎯 1. The Core Architecture Philosophy

Our VTT system is divided into two strict layers:
1. **The Static Data Layer**: Base statistics, official descriptions, and standard definitions. (PokéAPI / Campaign Databases)
2. **The Scripting Engine**: The visual trigger-condition-action logic that evaluates *what happens in combat* in real-time. (`RuleEvaluator`, `RuleInterpreter`)

To support unlimited custom content (Homebrew) and keep our code DRY, **hardcoded parameter values are strictly banned inside the scripting engine**. The rule engine defines the *format* of fields; the global Redux state feeds the selectable *options*.

```mermaid
graph TD
    A[PokéAPI Database] -->|Cached on Startup| C[Redux Store: pokeApiSlice]
    B[Firestore Homebrew] -->|Real-Time Sync| D[Redux Store: homebrewSlice]
    C -->|Aggregated & Sorted| E[useDynamicList Hook]
    D -->|Aggregated & Sorted| E
    E -->|Populates dropdowns| F[DynamicRuleBuilder UI]
```

---

## 📦 2. Global State & Caching Pipeline

Our state architecture relies on two key Redux slices loaded in `src/store/store.ts`:

### A. The PokéAPI Cache Slice (`pokeApiSlice.ts`)
Official database lists (e.g., 2,000+ items and 18+ types) are heavy. Querying PokéAPI directly on every character sheet load or autocomplete keystroke would hit rate limits.
- On startup, the hook automatically dispatches `fetchAllPokeApiData()`.
- Official items and types are fetched once, stripped of technical labels, and cached globally.

### B. The Homebrew State Slice (`homebrewSlice.ts`)
PokéAPI does *not* contain battle state variables like Weather, Hazards, or Volatile Statuses. These are defined natively in this slice along with standard defaults:
- **Default Lists**: Weather (`['Clear', 'Rain', ...]`), Statuses (`['Burn', 'Freeze', ...]`), Hazards (`['Stealth Rock', 'Spikes', ...]`), and Move Categories (`['Physical', 'Special', 'Status']`).
- **Custom Registers**: Slices storing DM-created elements loaded from Firebase (`customWeather`, `customStatus`, `customHazard`, `customItems`, `customTypes`).

---

## 🔄 3. Shared Real-Time Dynamic List Pipeline (`useDynamicList.ts`)

To populate autocomplete select boxes in the `DynamicRuleBuilder`, we use the unified hook:
```typescript
const items = useDynamicList('item', campaignId);
```

### Reference-Counted Shared Subscription Pattern
When a campaign is active, `useDynamicList` subscribes to Firestore in real-time for DM additions (`custom_items`, `custom_types`, `custom_hazards`, `custom_conditions`, `custom_environments`).
To prevent redundant sockets and performance lag, the hook uses a **shared reference count**:
- The first component that mounts `useDynamicList` establishes a single real-time stream for all five subcollections.
- Subsequent components using the hook increment the reference count and share the cached Redux streams.
- When the page changes and all hooks unmount, the count drops to `0`, automatically terminating the Firestore `onSnapshot` listeners to prevent memory leaks.

---

## 🛠️ 4. The Parameter Definition System (`RuleDictionary.ts`)

Parameters in `RuleDictionary.ts` are declared using the `ParameterDef` interface. To bind a dropdown directly to our global database cache, set the parameter type to `dynamic_list`:

```typescript
export interface ParameterDef {
  id: string;
  label: string;
  type: 'select' | 'target_selector' | 'number' | 'string' | 'dynamic_string' | 'dynamic_list';
  list_source?: 'weather' | 'status' | 'type' | 'item' | 'hazard' | 'move_category';
  options?: string[]; // Used ONLY if type is 'select' (fixed static options)
}
```

### Supported Dynamic Sources
- `weather`: Unified list of standard + homebrew weather.
- `status`: Unified list of standard statuses + custom DM conditions.
- `type`: PokéAPI types + custom homebrew types.
- `item`: PokéAPI items + custom homebrew items.
- `hazard`: Standard entry hazards + custom DM hazards.
- `move_category`: Physical, Special, or Status damage classifications.

---

## ⚡ 5. Visual Scripting & Rule Execution Flow

Every scripted effect (an Ability, an Item trigger, or a Move consequence) is represented as a `RuleBlock` array containing **Triggers**, **Conditions**, and **Actions**:

```typescript
export interface RuleBlock {
  event: { id: string; parameters?: Record<string, any> };
  conditions: Array<{ id: string; parameters?: Record<string, any>; group?: number }>;
  actions: Array<{ id: string; parameters?: Record<string, any> }>;
}
```

### A. Triggers (WHEN) — Defined in `RuleEvaluator.ts`
Fires when specific events occur in battle:
- `on_turn_start` / `on_turn_end`: Start or end of round checks.
- `on_enter_field`: Activates on switch-in (e.g., Intimidate).
- `on_attack_hit`: Fires on successful hit (supports checking move categories).
- `on_damage_taken`: Activates when hurt (supports checking source category like Weather/Hazard).
- `on_hp_drops_below`: Fires when HP falls past a threshold.
- `on_fainting`: Fires exactly when an entity hits 0 HP.
- `on_stat_drop`: Triggers when stats are lowered.
- `on_weather_change` / `on_healing`: Triggers on state change.

### B. Conditions (IF) & Explicit OR Groups
Conditions evaluate combat state to see if actions are allowed. 
We support **Explicit OR logic** through `Condition Groups` (e.g., Group `0`, Group `1`):
1. Conditions inside the *same group* are evaluated with **AND** logic (all must be true).
2. The overall ability executes if **ANY** of the condition groups evaluate to true (**OR** logic).
3. Evaluators include:
   - `Entity Type Is` (checks active typing).
   - `Current Weather Is` (checks weather stage).
   - `Entity Has Status` (checks Volatile/Non-volatile conditions).
   - `Entity HP % Is` (supports `<, >, =` math operations).
   - `Compare Stats` (e.g., `User Speed > Target Speed`).
   - `Entity Affected By Hazard` (Stealth Rock, Spikes).

### C. Safe Mathematical Formulas
Formulas support complex tabletop math, D&D dice rolling, and active battle variables:
- **Placeholders**: `[user.level]`, `[user.max_hp]`, `[target.max_hp]`, `[damage_dealt]`, `[damage_taken]`.
- **D&D Dice Parsing**: e.g., `2d6 + 4` is automatically resolved and rolled using secure JS engines.
- **Example**: `[user.max_hp] * 1/16` evaluates cleanly to calculate status passive recovery.

---

## 📝 6. Developer Integration Rules

When writing code to fetch or modify items/moves/abilities, always adhere to the following sequence:

### 1. Database Lookup Priority
When fetching details for any entity, **always check local homebrew databases first**.
```typescript
const fetchEntityData = async (name: string, campaignId?: string) => {
  // 1. Check local homebrew lists in Firestore first
  if (campaignId) {
    const customList = await getCustomItemsList(campaignId);
    const custom = customList.find(i => i.name === name);
    if (custom) return custom;
  }
  
  // 2. Fall back to PokeAPI wrappers
  return fetchOfficialItem(name);
};
```

### 2. Backward Compatibility
- Ensure all prop signatures in general widgets (like `DynamicRuleBuilder`) specify `campaignId` as **optional** (`campaignId?: string`).
- Always implement the URL search fallback inside core widgets:
  ```typescript
  const [searchParams] = useSearchParams();
  const activeCampaignId = campaignId || searchParams.get('campaignId') || '';
  ```
- This guarantees that components render safely inside standard compendiums or deep links even without direct parent injection.

---

## 🛡️ 7. Math & Combat Resolution Standards

All combat calculations must execute through isolated, type-safe functional modules inside `src/engine/`. To prevent visual or functional calculation bugs, adhere to these mathematical guidelines:

### 1. Mandatory Level & Nature Stat Scaling
* **No Unscaled Stats:** Raw species base stats (e.g. Speed, Attack) must never be used directly in combat logic (like Speed for Initiative timelines or Attack/Defense for damage).
* **Formula Execution:** You must calculate scaled statistics dynamically by factoring in the combatant's active **Level** and **Nature** before applying combat stages or status modifiers:
  $$\text{Stat}_{\text{scaled}} = \left\lfloor \frac{(2 \times \text{Stat}_{\text{base}} + 31) \times \text{Level}}{100} \right\rfloor$$
  $$\text{Stat}_{\text{effective}} = \lfloor (\text{Stat}_{\text{scaled}} + 5) \times \text{Multiplier}_{\text{Nature}} \rfloor$$

### 2. Environmental Field Conditions
* **Weather & Terrain Integration:** Base damage calculation must verify current active field states:
  * **Sun:** Boosts Fire-type move power by $1.5\times$, reduces Water-type move power by $0.5\times$.
  * **Rain:** Boosts Water-type move power by $1.5\times$, reduces Fire-type move power by $0.5\times$.
  * **Sandstorm:** Boosts Special Defense of Rock-type Pokémon by $1.5\times$.
* **Turn-End Sweeps:** Round cleanup logic must execute dynamic damage ticking for conditions like Sandstorm or Hail on all active on-field combatants.

### 3. Critical Hit & Status Exception Logic
* **Critical Hit Stage Bypass:** When resolving a critical hit, the damage engine must ignore the attacker's negative stat stages (stage $< 0$) and the defender's positive stat stages (stage $> 0$) to preserve competitive gameplay fidelity.
* **Burn Physical Penalty:** The status resolver must cut the physical Attack stat of any burned combatant in half ($0.5\times$), unless the combatant has an ability/trait (like Guts or a custom dynamic exception) that explicitly suppresses this penalty.

### 4. Safety Floors and Bounds Clamping 
* **Zero and Negative Clamping:** Clamp critical variables to safe bounds before executing complex exponents or divisions:
  * HP values must never fall below `0`.
  * Catch modifiers or base rates must be clamped at a minimum of `0` (e.g. `Math.max(0, rate)`) to prevent taking fractional exponents of negative values, which yields `NaN` and crashes UI views.
* **Type-Safety Fallbacks:** Always define safety fallbacks for unmapped types or homebrew categories, returning neutral (1.0x) multiplier results instead of failing or throwing exceptions.
