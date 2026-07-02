# Workspace Rules for AI Coding Assistants

These rules prevent destructive commands and guard against accidental code loss when pair programming in this workspace.

---

## Git Safety Guidelines

### 1. Verify Workspace State First
*   Before running any command that switches branches, resets files, or discards local changes (e.g., `git checkout`, `git reset`, `git switch`), the agent **MUST** run `git status` and `git diff` to inspect the state.
*   If uncommitted local changes exist, the agent **MUST** present them to the user and obtain explicit approval before executing any destructive operations.

### 2. Prefer Stashing Over Discarding
*   Never run destructive commands like `git reset --hard` or `git checkout .` to clear files automatically.
*   Propose using `git stash` instead, so that the modifications are saved in the stash history and can be recovered via `git stash pop` or `git reflog`.

### 3. Promote Incremental Checkpoints
*   Prompt the user to commit or stage their files incrementally at logical breakpoints. This ensures Git's reference history (`git reflog`) is updated with working recovery points.
