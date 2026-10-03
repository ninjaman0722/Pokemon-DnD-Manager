# Skill: Tailwind 4 Fluid Design & MUI Theming

## Description
Expertise in Tailwind CSS v4 and its integration with Material UI, specifically focusing on `@container` queries, fluid scaling, and applying Tailwind classes to override/enhance MUI styles.

## Goal
To generate responsive, mobile-first JSX layouts using Tailwind for grids/spacing and MUI for stateful logic (disabled, focus).

## Instructions
1. Use `@container` on parent elements and `@([size])` variants for child components.
2. Enforce a minimum hit area of `44px` (using MUI `size="large"` or Tailwind padding overrides) for all interactive elements.
3. Apply Tailwind classes via the `className` prop on MUI components. Ensure MUI's theme breakpoints are respected in Tailwind configurations.
4. For complex states, map MUI's semantic colors (e.g., `palette.primary`, `palette.error`) using custom Tailwind tokens or the `sx` prop when necessary.

## Constraints
- **CRITICAL**: Do NOT use arbitrary hex codes (e.g., `bg-[#ff0000]`). Use semantic classes or MUI's theme palette.
- Do NOT use fixed pixel widths for text; use relative units or `clamp()`.
