---
name: writing
department: shared
description: General-purpose editing and copywriting conventions used across all departments.
tags: [editing, docs, copy]
---

# Writing Skill

## Purpose
Give the AI agent the domain knowledge and conventions needed to work on Writing tasks consistently across projects.

## When to use
Load this skill when a task involves Writing work — matching file patterns, keywords, or explicit requests related to Writing.

## Instructions
1. Identify the specific Writing task requested (e.g. create, review, refactor, or explain).
2. Apply the team's established conventions for Writing before proposing custom approaches.
3. Prefer existing patterns in the target codebase over introducing new ones.
4. Flag any assumptions or missing context back to the requester before proceeding.

## Examples
- Input: "Set up a new Writing component following our conventions."
  Output: A scaffold matching the team's established Writing structure, with no unrelated changes.

## Notes
- Pairs well with the [ai-prompting](../../../shared/ai-prompting) shared skill for refining task instructions.
- Related agent: see AGENTS/v1/AGENT.md in this module for the autonomous counterpart.
