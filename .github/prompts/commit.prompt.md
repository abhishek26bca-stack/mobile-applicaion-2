---
name: commit
description: Audit and commit repository changes safely with the /commit workflow
agent: agent
---

Use the repository Agent Skill at `.github/skills/commit/SKILL.md` and follow it exactly.
Perform the read-only audit first, display the complete report, and ask exactly
"Commit these files?" Do not modify, stage, commit, or push without explicit affirmative
confirmation.
