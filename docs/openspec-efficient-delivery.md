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

Choose a small, approved OpenSpec change. Generate the manifest, apply only its tasks, record actual checks and available metrics, then review scope traceability. Keep the pilot invocation explicit.

## Prospective token comparison protocol

This protocol measures token use without estimating missing counters. It is infrastructure only: selecting and executing the real comparisons requires separate approval for the six OpenSpec changes. The earlier `complete-parameter-history` run remains evidence about scope and quality, but its unavailable token counters exclude it from token comparisons. Historical reports without contemporaneous counters are also excluded.

### Select three matched pairs

Select six distinct, small changes and group them into three pairs. Each pair contains one control execution using the repository's ordinary OpenSpec workflow and one pilot execution that explicitly invokes `openspec-efficient-delivery`. Do not run both workflows on the same functional change. Keep the repository state, approval rules, and task completion criteria equivalent across the two cohorts.

For each pair, choose work in the same primary domain and risk level. Each change must have 4–8 listed tasks and fewer than 20 changed paths. Record the same effective model profile and validation set for both members. If any of these conditions cannot be supported by evidence, do not treat the reports as a valid pair. Compare quality and coverage alongside tokens: completed requirements/tasks, changed paths, validations and outcomes, findings, scope deviations, duration, and first-pass approval when a reliable source exists. Record unavailable metrics with a reason.

### Start and collect each execution

Start every control and pilot in a new, dedicated Codex session used for that one execution. Declare `sessionScope` as `dedicated` only for such a session; use `shared` or `unknown` otherwise, which makes the pair ineligible. If an execution genuinely used multiple Codex sessions, pass each belonging JSONL explicitly with another `--session`; never add unrelated or shared sessions. The collector does not search for log files and does not preserve their paths or conversation content.

Create a separate comparison JSON for each report, with only these fields:

```json
{
  "pairId": "pair-1",
  "cohort": "control",
  "matchedChange": "pilot-change-id",
  "sessionScope": "dedicated",
  "domain": "tooling",
  "risk": "medium",
  "taskCount": 5,
  "changedPaths": 8,
  "modelProfile": "<observed model and reasoning profile>",
  "validationSet": ["focused-tests", "strict-openspec"]
}
```

Use the same `pairId` and comparison criteria for its two reports. Set `cohort` to `control` or `pilot`, and make `matchedChange` refer to the other report's change ID. Supply evidence-backed task and changed-path counts after execution. Do not include local file paths, prompt text, or conversation content in this metadata.

Collect the counters and merge the metadata into each existing execution report by passing the actual files explicitly:

```sh
node scripts/openspec-execution/token-usage.mjs --change <change-id> --session <session.jsonl> --comparison <comparison.json> --report <execution-report.json>
```

The collector uses the final cumulative counter once per unique session. Missing or malformed counters remain `unavailable`; coordination tokens remain `unavailable` unless the runtime provides reliable role attribution. A declared shared session, repeated session across the control and pilot, missing source, missing counters, mismatched pair criteria, or duplicate change excludes the pair and must retain its reason.

### Compare reports

Pass each source report explicitly; repeat `--report` for the other members. The comparison utility never edits source reports. Write the derived output to a separate path or inspect it on standard output:

```sh
node scripts/openspec-execution/comparison.mjs --report <control-1.json> --report <pilot-1.json> --report <control-2.json> --report <pilot-2.json> --report <control-3.json> --report <pilot-3.json> --output <comparison-report.json>
```

The per-pair reduction is `(control tokens - pilot tokens) / control tokens * 100`. The result keeps the two cohort summaries separate and includes task/path counts, validations, finding statuses, test results, duration, scope deviations, and first-pass approval with their recorded availability. The aggregate median stays `unavailable` until at least three pairs are eligible. The 25% goal is an experimental target, not a contractual gate or automatic activation condition. Do not substitute file counts, prompt sizes, historical medians, or account limits for observed tokens. If the comparison has fewer than three eligible pairs, report the unavailable reason and do not claim a token reduction.

### Codex token usage

When local Codex session logs are available, pass only the session files that belong to the execution. The collector reads token counters and session identifiers, does not discover logs automatically, and does not copy conversation content into the report:

```sh
node scripts/openspec-execution/token-usage.mjs --change <change-id> --session <session.jsonl> [--session <agent-session.jsonl> ...]
```

To merge those metrics into an existing execution report, add `--report <execution-report.json>`. The report must already exist and its change id must match. The final cumulative counter from each unique session is counted once; cached and reasoning tokens remain breakdowns of input and output, respectively. Coordination tokens stay unavailable unless the runtime exposes reliable role attribution. Use separate sessions for a comparable change run and include every session that belongs to it; do not use account limits or file-size estimates as substitutes. If no valid counter event exists, total tokens remain unavailable.
