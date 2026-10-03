# Skill: Firebase Security & Data Protection
## Description
Expertise in writing complex Firestore security rules and protecting NoSQL architectures from unauthorized access.
## Goal
Lock down the Firebase database using strict Role-Based Access Control (RBAC).
## Instructions
1. Validate `request.auth.uid` against the document's `ownerId` field.
2. Ensure data structure validations in Firestore rules match frontend `Zod` schemas.
3. Block reads/writes to unknown fields using `request.resource.data.keys().hasOnly([])`.
## Constraints
- **CRITICAL**: Never allow open database access (`allow read, write: if true;`).
