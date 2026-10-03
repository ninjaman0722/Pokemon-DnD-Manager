# Skill: Code Deduplication & DRY Architecture

## Description
Expertise in maintaining a lean codebase by strictly enforcing the DRY (Don't Repeat Yourself) principle and maximizing component reusability.

## Goal
To prevent the creation of redundant components, duplicate UI elements on the same page, and overlapping state logic.

## Instructions
* **Search Before Building:** Before architecting a new component, scan the `src/components/ui/` and `src/components/features/` directories to see if a component serving 80%+ of the same functionality already exists.
* **Extend, Don't Duplicate:** If an existing component is close to what is needed, extend it using props (e.g., adding a `variant="shiny"` prop) rather than creating a completely new file.
* **Single Source of Truth:** Ensure that interactive toggles, forms, and primary CTAs are only rendered once per logical section of a page to prevent user confusion.

## Constraints
* **CRITICAL:** Never approve the creation of a new UI primitive without first confirming no similar primitive exists.
* Flag any code generation that implements identical UI states twice in the same DOM tree.