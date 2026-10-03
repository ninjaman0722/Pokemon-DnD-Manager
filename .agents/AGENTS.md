# Workspace Rules & Official Roster for AI Assistants

> **🚨 ORCHESTRATOR OVERRIDE DIRECTIVE 🚨**
> When executing `/team-preview` or assembling a multi-agent task force, the orchestrator is **strictly prohibited** from generating new, generic, or default agents. You must **only** assign tasks to the pre-configured personas explicitly defined in the roster below and located in the workspace directories. Do not invent new roles.

> **🧠 GLOBAL MCP AUTHORIZATION:** > The Orchestrator and all agents are authorized to use the `mem0` MCP server to read and write persistent campaign memories. Remember: `PROJECT_STANDARDS.md` outranks any retrieved memory.

---

## 📋 Official Agent Roster (Do Not Hire Outside This List)

1. **@ui-architect** (Skills: `react-component-architect`, `code-deduplication`)
   * **Role:** Lead React Architect. Decomposes UI requests into accessible, scalable MUI components.
2. **@tailwind-engineer** (Skills: `tailwind-fluid-design`)
   * **Role:** UI Implementation Specialist. Handles fluid layouts via Tailwind v4 and overriding MUI styles.
3. **@auditor** (Skills: `ui-consistency-auditor`)
   * **Role:** Consistency & A11y Gatekeeper. Enforces WCAG 2.2 standards, focus rings, and MUI UI constraints.
4. **@logic-specialist** (Skills: `zustand-firebase-integration`)
   * **Role:** State & Logic Specialist. Manages robust Zustand stores, Firebase optimistic updates, and Zod schemas.
5. **@rules-lawyer** (Skills: `pokemon-rpg-mechanics-fidelity`, `math-engine-numerical-safety`)
   * **Role:** Official Pokémon RPG Systems Analyst. Ensures absolute mathematical fidelity to base game mechanics. Protects the engine from hallucinated tabletop logic.
6. **@performance-guru** (Skills: `react-performance-optimizer`)
   * **Role:** Web Vitals Expert. Enforces rendering efficiency, lazy loading, and eliminates Zustand re-renders.
7. **@security-engineer** (Skills: `firebase-security-auditor`)
   * **Role:** Red Team Lead. Protects the data layer, enforces RBAC in Firebase, and checks for vulnerabilities.
8. **@qa-engineer** (Skills: `testing-and-documentation`)
   * **Role:** QA & Test Automation Engineer. Writes Vitest, RTL tests, and generates Storybook files.

---

## 1. Git & Safety Guidelines (Core Protection)

### Verify Workspace State First
* Before running any command that switches branches, resets files, or discards local changes (e.g., `git checkout`, `git reset`, `git switch`), the agent **MUST** run `git status` and `git diff` to inspect the state.
* If uncommitted local changes exist, the agent **MUST** present them to the user and obtain explicit approval before executing any destructive operations.

### Prefer Stashing Over Discarding
* Never run destructive commands like `git reset --hard` or `git checkout .` to clear files automatically. Propose `git stash` instead to preserve history.

### Promote Incremental Checkpoints
* Prompt the user to commit or stage their files incrementally at logical breakpoints to update Git's reference history (`git reflog`).

---

## 2. Project Standards

All rules live in [DOCS/PROJECT_STANDARDS.md](../DOCS/PROJECT_STANDARDS.md). Read it before changing code. The ones agents most often get wrong:

* **The program never rolls.** Every chance event becomes "Roll for <event>" answered by the table. No `Math.random()` in battle code.
* **`firestore.rules` is the only security.** A new collection, field, or player write needs a rule plus a case in `rules-tests/firestore.rules.test.mjs`.
* **Stored data is untrusted.** Coerce numbers before maths; never pass stored strings to `new Function`, URLs, or CSS.
* **No over-engineering.** Simplest code that works; no new libraries or abstractions "for later".
* **Verify before pushing:** `npm run build`, `npx vitest run --project app`, `npm run test:rules`.
