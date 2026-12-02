# OpenSpec efficient delivery pilot

## Invocation

Invoke `.agents/skills/openspec-efficient-delivery` only after an explicit request to apply an approved change. Generate its impact manifest with:

```sh
node scripts/openspec-execution/analyze.mjs <change-id>
```

Stop when the manifest is `blocked`; resolve its listed missing artifacts or ask the user about material ambiguity. The standard OpenSpec proposal and apply skills remain available without this pilot.

## Approval and scope

The user approves the OpenSpec change before application. The manifest guides routing and expected paths but does not replace OpenSpec requirements or authorize new behavior. Keep one code writer and at most two concurrent reviewers by default. Record any approved exception in the execution report.

## Rollback

Stop invoking the pilot skill. Existing OpenSpec workflows continue to work. Remove generated manifests under `.artifacts/openspec-execution/` only when the user asks for cleanup; they are local derived evidence, not application state.

## Retrospective cases

Run `node scripts/openspec-execution/analyze-archive.mjs support-compact-dian-qr-format` and `node scripts/openspec-execution/analyze-archive.mjs recover-offline-invoice-submissions` for read-only routing analysis. These commands read archived artifacts and emit manifests; they do not execute historical tasks.

## Real pilot

Choose a small, approved OpenSpec change. Generate the manifest, apply only its tasks, record actual checks and available metrics, then review scope traceability. Compare three real changes before deciding whether the pilot reduces effort without lowering quality.

### Codex token usage

When local Codex session logs are available, pass only the session files that belong to the execution. The collector reads token counters and session identifiers, does not discover logs automatically, and does not copy conversation content into the report:

```sh
node scripts/openspec-execution/token-usage.mjs --change <change-id> --session <session.jsonl> [--session <agent-session.jsonl> ...]
```

To merge those metrics into an existing execution report, add `--report <execution-report.json>`. The report must already exist and its change id must match. The final cumulative counter from each unique session is counted once; cached and reasoning tokens remain breakdowns of input and output, respectively. Coordination tokens stay unavailable unless the runtime exposes reliable role attribution. Use separate sessions for a comparable change run and include every session that belongs to it; do not use account limits or file-size estimates as substitutes. If no valid counter event exists, total tokens remain unavailable.
