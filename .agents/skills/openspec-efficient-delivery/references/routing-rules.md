# Routing rules

The executable source is `scripts/openspec-execution/registry.json`; do not duplicate its path and command mappings here.

- Low risk and localized: developer only.
- MongoDB persistence: developer and DBA.
- Visual behavior: UX reviewer.
- Cross application, public contract, new dependency, or sensitive authorization/data: architecture reviewer; add focused security review when relevant.
- Medium/high risk, integration, regression, or final evidence: QA reviewer.
- QA and domain reviewers return findings only. Developer owns normal code edits.
- Limit parallel reviewers to two unless the user records an exception.
