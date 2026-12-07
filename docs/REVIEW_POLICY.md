# Review policy

This repository is open source, but `master` is owner-controlled.

## Required flow

1. Contributors create a branch from `master`.
2. Changes are submitted through a pull request.
3. GitHub Actions must pass.
4. `CODEOWNERS` requests review from `@Age-1024`.
5. The owner reviews the diff, tests, compatibility, safety, and documentation.
6. Only the owner merges the pull request into `master`.

Direct pushes to `master` should be disabled in GitHub branch protection. Repository administrators may retain emergency bypass rights, but ordinary feature work must use the pull-request flow.

## Review priorities

- No hidden side effects or unsafe automation.
- Deterministic tools and reproducible evidence.
- DSH compatibility and clean plugin loading.
- Tests for changed behavior.
- Clear English/Chinese user-facing documentation.
- Small, reviewable commits.
