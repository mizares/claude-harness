---
name: spec-management
description: Manages project technical spec files. Always use when the user mentions creating a spec, reading a spec, modifying a spec, splitting a feature into parent/child specs, reviewing spec structure, detecting bugs or inconsistencies in a spec, or any task involving files in .claude/spec/. Also trigger when the user says "new feature", "new endpoint", "implement", "specify" or "plan implementation".
---

# Spec Management

Spec files are the technical contract between design and implementation. No spec, no code.

## Mandatory spec structure

- **Overview**: What is being implemented and why.
- **Type**: Category — new feature, refactoring, performance improvement.
- **Date**: Creation date or last update.
- **Requirements**: Functional and non-functional requirements.
- **Design**: Architectural decisions, component structure, state management and interactions.
- **Implementation Steps**: Step-by-step implementation guide.
- **Testing Strategy**: How to validate that the implementation is correct.
- **Security**: Relevant security considerations.
- **Status**: Current state, blockers and progress.

## Storage and nomenclature

Path: `.claude/spec/<domain>/`. Format: `NN_feature-name-YYYY-MM-DD.md`. First spec in a domain starts at `00_`. Following specs are numbered sequentially. Domains are defined by PROJECT.md.

## Simple specs

One spec per feature. If the feature is atomic and without complex dependencies, a single file is sufficient.

## Dependent specs

A spec that depends on another spec has, as its first Implementation Step, "Spec NN closed and committed". Never start implementing a spec while the spec it depends on is still open or uncommitted, even if that spec is already implemented and green. Each spec is implemented, closed and committed before the next one starts, so every spec maps to exactly one commit. Specs are delegated to the `implementer` agent one at a time (CLAUDE.md, Delegation).

## Parent/child specs

Propose split to user when detected: more than one domain involved, components that can be implemented/tested independently, or risk of spec being too long.

Nomenclature:

```
NN_feature-name-YYYY-MM-DD.md          ← Parent: orchestration
NNa_component-name-YYYY-MM-DD.md       ← Child A
NNb_component-name-YYYY-MM-DD.md       ← Child B
```

Parent spec contains: complete feature overview, split criteria and implementation order, shared architectural decisions, list of children with status, and closure criteria.

Child specs follow standard structure and include at the beginning: `parent: NN_feature-name-YYYY-MM-DD.md`.

Closure: each child closes with its own commit. Parent closes when all children are closed.

## Behavior with bugs or inconsistencies

When bug in spec: stop flow, describe the problem, propose concrete correction, wait for approval before continuing.

When derived flow or uncovered dependency: alert user, describe what remains uncovered, propose structure of complementary spec. Don't create it without approval.

## Reading context

Review `.claude/docs/` before generating or suggesting changes to a spec. Ignore `closed/` — doesn't influence current implementation. Only active specs are source of truth.

## Language policy

All `.claude/` documentation is in English for token efficiency.  
 This applies to: `CLAUDE.md`, `PROJECT.md`, `rules/`, `docs/`, `spec/`, `skills/`.
