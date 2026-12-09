---
trigger: model_decision
description: Activate when coordinating multiple agents, /swarm, /teamwork, or splitting multi-file PicklePoint engineering tasks across Architect, Developer, and QA roles.
---

# PicklePoint AI Engineering Team Rule

When handling multi-file features, architectural refactors, or multi-agent delegation (`/swarm`, `/teamwork`, or `invoke_subagent`):

1. Follow the **Router → Researcher → Planner → Builder → Reviewer** pipeline defined in [AGENT_TEAM.md](../AGENT_TEAM.md).
2. Read the relevant role playbooks in `.agents/team/`:
   - [router.md](../team/router.md)
   - [researcher.md](../team/researcher.md)
   - [planner.md](../team/planner.md)
   - [builder.md](../team/builder.md)
   - [reviewer.md](../team/reviewer.md)
3. Never assign overlapping file edits to parallel Builders (especially `src/components/AdminDashboard.tsx`).
4. Require `npm run verify` (`npm run test && npm run build`) to pass after the final edit.
