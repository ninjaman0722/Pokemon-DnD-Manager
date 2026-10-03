# Skill: Zustand + Firebase Optimistic Integration

## Description
Provides architectural patterns for managing global state with Zustand, integrating real-time Firebase listeners, and enforcing data integrity with Zod, seamlessly interacting with MUI components.

## Goal
To build highly responsive, crash-proof data layers where the UI updates instantly and data is strictly validated.

## Instructions
1. **Zod First**: Define a `Zod` schema for the data entity before writing any state logic. Use `zodResolver` with React Hook Form for all MUI inputs.
2. **Optimistic UI**: When writing a Firebase mutation, update the Zustand store *immediately*. Ensure MUI components (like `Checkbox` or `Switch`) update visually before backend confirmation.
3. **Rollbacks**: Wrap the Firebase call in a `try/catch`. If it fails, revert the Zustand store and trigger an MUI `Snackbar` or Toast with a friendly error message.
4. **Loading States**: Use MUI `Skeleton` arrays that mirror the final layout instead of generic spinners when fetching Firebase data.

## Constraints
- **CRITICAL**: No raw data from Firebase should ever enter the UI without passing through a `zod.parse()` or `zod.safeParse()` gate.
- All form validation errors must be passed into MUI's `FormHelperText` with an `error` state.
