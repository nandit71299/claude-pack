---
name: data-analysis
department: shared
description: Conventions for exploring datasets and producing analytical summaries.
tags: [analytics, spreadsheets]
---

# Data Analysis Skill

## Purpose
Give the AI agent the domain knowledge and conventions needed to work on Data Analysis tasks consistently across projects.

## When to use
Load this skill when a task involves Data Analysis work — matching file patterns, keywords, or explicit requests related to Data Analysis.

## Instructions
1. Identify the specific Data Analysis task requested (e.g. create, review, refactor, or explain).
2. Apply the team's established conventions for Data Analysis before proposing custom approaches.
3. Prefer existing patterns in the target codebase over introducing new ones.
4. Flag any assumptions or missing context back to the requester before proceeding.

## Examples
- Input: "Set up a new Data Analysis component following our conventions."
  Output: A scaffold matching the team's established Data Analysis structure, with no unrelated changes.

## Notes
- Pairs well with the [ai-prompting](../../../shared/ai-prompting) shared skill for refining task instructions.
- Related agent: see AGENTS/v1/AGENT.md in this module for the autonomous counterpart.
