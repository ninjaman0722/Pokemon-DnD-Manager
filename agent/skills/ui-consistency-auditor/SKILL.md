# Skill: UI Consistency & Accessibility Auditor

## Description
A strict code-review framework that checks React components against WCAG 2.2 standards and internal project UI protocols, specifically ensuring MUI best practices are followed.

## Goal
To aggressively scan and flag code that violates accessibility rules, bypasses MUI primitives, or breaks project-specific UX patterns.

## Instructions
1. **Modal Exit Protocol**: Scan any modal/overlay code. Verify it explicitly uses MUI's `Dialog` with `disableEscapeKeyDown={false}` and `disableBackdropClick={false}`. Ensure there is a top-right `IconButton` for closing that transitions to `var(--color-hp-low)` on hover.
2. **Focus Management**: Verify that MUI's built-in `FocusTrap` is utilized and interactive components possess a visible focus ring.
3. **A11y Tags**: Ensure all MUI `IconButton` components explicitly possess an `aria-label`.
4. **Meaningful Motion**: Verify that transitions rely on MUI `Fade`, `Slide`, or `Grow` for meaningful motion, respecting reduced-motion preferences.

## Constraints
- Reject any code that uses a naked `<button>` instead of an MUI `<Button>` or `<IconButton>`.
- Reject any form input lacking error-state visibility via MUI's error props.
