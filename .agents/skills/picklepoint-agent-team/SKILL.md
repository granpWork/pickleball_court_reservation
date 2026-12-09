---
name: picklepoint-agent-team
description: >-
  Orchestrate the PicklePoint AI Engineering & Architecture Team (Router, Researcher,
  Planner, Builder, Reviewer) using subagents or /swarm with strict file ownership
  and npm run verify gates.
---

# PicklePoint AI Engineering Team Skill

Use this skill when splitting a feature, refactor, or bugfix across multiple specialized agents in this repository.

## 1. Team Charter & Role Files
- Master charter: `.agents/AGENT_TEAM.md`
- Role playbooks:
  - `.agents/team/router.md` — Triage & pipeline selection
  - `.agents/team/researcher.md` — Read-only root-cause & schema tracing
  - `.agents/team/planner.md` — Architecture, contracts, & file ownership
  - `.agents/team/builder.md` — Implementation & Vitest regression tests
  - `.agents/team/reviewer.md` — Security, hooks, quality, & `npm run verify` gate

## 2. Subagent Brief Templates

### Researcher Brief
> Read `.agents/team/researcher.md`. Investigate `<topic/bug>` across `src/` without editing any files. Trace Firestore collections (`bookings`, `openplay_registrations`, `courts`, `companies`), `localStorage` keys, and existing tests. Return exact file paths, line numbers, and root causes.

### Builder Brief
> Read `.agents/team/builder.md` and `AGENTS.md`. Implement `<approved task>` modifying ONLY `<assigned files>`. Write/update Vitest tests in `src/**/__tests__/`, then run `npm run verify` and report exact results.

### Reviewer Brief
> Read `.agents/team/reviewer.md`. Review the diff for multi-tenant isolation, `pending_verification` integrity, ID deduplication, React Rules of Hooks safety, and verify `npm run verify` passes with 0 errors.
