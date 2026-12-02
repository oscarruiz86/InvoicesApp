---
name: openspec-efficient-delivery
description: Govern implementation of an approved OpenSpec change with a compact impact manifest, scope traceability, conditional specialist routing, and proportionate existing checks.
---

# OpenSpec efficient delivery

Use only after the user explicitly asks to apply an OpenSpec change. Run `node scripts/openspec-execution/analyze.mjs <change>` first and stop if its manifest is blocked. Treat the OpenSpec artifacts as the source of truth and the generated manifest as a routing aid.

Implement only listed tasks and requirements. Keep one code writer, activate only selected specialists, and normally use no more than two concurrent subagents. Reviewers return concise findings or evidence and do not edit code. Do not fix unrelated findings; record evidence and impact for later review. Ask before changing behavior or materially expanding paths.

Before closing, compare the working diff with the manifest, map every changed file to a task and requirement, and report focused commands with exact outcomes. Never describe unrun checks or unavailable token counts as observed.

Load [routing rules](references/routing-rules.md) when deciding specialist activation and [validation matrix](references/validation-matrix.md) when selecting checks. Use [scope control](references/scope-control.md) when the diff includes unexpected files or an unrelated issue is discovered.
