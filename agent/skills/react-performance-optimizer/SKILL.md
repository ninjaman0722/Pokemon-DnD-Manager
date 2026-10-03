# Skill: React & MUI Performance Optimization
## Description
Techniques for identifying performance bottlenecks in React 19+, focusing on Zustand state scoping and MUI render lifecycles.
## Goal
Achieve 95+ Lighthouse Performance scores and eliminate UI jank.
## Instructions
1. **Zustand Selectors**: Ensure `useStore` hooks use granular selectors or `useShallow`.
2. **Memoization**: Apply `useMemo` for expensive data filtering and `useCallback` for functions passed to pure components.
3. **MUI Optimization**: Ensure tree-shaking is functioning correctly for `@mui/material` imports.
## Constraints
- **CRITICAL**: Never allow large blocking synchronous tasks on the main thread.
- Reject heavy hidden MUI components that don't utilize `keepMounted={false}`.
