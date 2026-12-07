# How to work with the DClub agent

## Start every new session with
“Read AGENTS.md and `.agents/skills/dclub-production-engineer/SKILL.md`. Read `docs/engineering/PROJECT_MAP.md`, `AUDIT.md`, and `KNOWN_ISSUES.md`. Check git status and current commit. Summarize current verified state and propose the next single highest-priority task. Do not edit until I approve the plan.”

## For an individual bug
“Use BUGFIX mode. Reproduce [issue]. Trace it through the real call chain. Give me evidence and a minimal plan before edits. Add a regression test, run verification, inspect the diff, and report exact results.”

## For performance
“Use PERFORMANCE mode. Establish a baseline first. Profile this specific route/API. Do not change caching or architecture until you show the measured bottleneck. Compare before/after and verify behavior.”

## For cleanup
“Use REFACTOR mode. Inventory suspected dead code and duplicate paths with evidence; do not delete yet. Show dependency/reference analysis and a staged deletion plan. Then remove only an approved small batch and run checks.”

## For release
“Use RELEASE mode against staging only. Execute the release gate; no deployment, production migration, real payment, shipment or SMS action without explicit approval.”
