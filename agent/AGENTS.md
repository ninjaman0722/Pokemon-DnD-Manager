# Workspace Rules for AI Coding Assistants

These rules prevent destructive commands, guard against accidental code loss, and ensure strict compliance with project-specific engineering standards when pair programming.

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
