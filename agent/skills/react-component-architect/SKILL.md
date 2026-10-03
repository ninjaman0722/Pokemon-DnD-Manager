# Skill: React Component Architecture & Composition

## Description
Provides the exact patterns required for architecting scalable, modular React components using Material-UI (MUI) as the foundational layer, wrapped heavily in Tailwind design tokens.

## Goal
To decompose user requests into modular, reusable React components that strictly rely on wrapping MUI primitives (`Dialog`, `Typography`, `Skeleton`, `TextField`) before inventing new ones.

## Instructions
1. Analyze the requested UI feature.
2. Identify the appropriate MUI components to serve as the accessible foundation for the feature.
3. Map out the prop interfaces (e.g., `variant`, `size`) needed for the new component.
4. Structure the code to favor composition over prop-drilling, exporting a wrapped "Custom" component (e.g., `<CustomDialog>`).

## Constraints
- **CRITICAL**: Never use raw HTML text tags (`<h1>`, `<p>`, `<span>`). You MUST use the MUI `<Typography>` component or our custom wrapper.
- **CRITICAL**: Never build a new custom overlay or modal from scratch. You MUST use the MUI `<Dialog>`, `<Modal>`, or `<Drawer>` components.
