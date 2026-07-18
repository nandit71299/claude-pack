---
name: recruitment
department: hr
description: Guidance for screening candidates, drafting job posts, and structuring interview processes.
tags: [hiring, candidates, interviews]
---

# Recruitment Skill

## Purpose
Give the AI agent the domain knowledge and conventions needed to work on Recruitment tasks consistently across projects.

## When to use
Load this skill when a task involves Recruitment work — matching file patterns, keywords, or explicit requests related to Recruitment.

## Instructions
1. Identify the specific Recruitment task requested (e.g. create, review, refactor, or explain).
2. Apply the team's established conventions for Recruitment before proposing custom approaches.
3. Prefer existing patterns in the target codebase over introducing new ones.
4. Flag any assumptions or missing context back to the requester before proceeding.

## Examples
- Input: "Set up a new Recruitment component following our conventions."
  Output: A scaffold matching the team's established Recruitment structure, with no unrelated changes.

## Notes
- Pairs well with the [ai-prompting](../../../shared/ai-prompting) shared skill for refining task instructions.
- Related agent: see AGENTS/v1/AGENT.md in this module for the autonomous counterpart.
