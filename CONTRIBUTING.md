# Contributing

Thanks for helping improve AI Agent Coach.

## Development

```bash
npm install
npm run check
```

## Guidelines

- Keep the plugin safe by default: do not add implicit file edits, shell execution, or production deployment.
- Keep host tools deterministic and evidence-oriented.
- Preserve compatibility with the declared DSH 0.2.x range.
- Update both `README.md` and `README.zh.md` when user-facing behavior changes.
- Add or update smoke coverage for new host exports and package assets.

## Pull requests

All changes must come through a pull request. Direct pushes to `master` are disabled by repository policy, and `CODEOWNERS` requests review from `@Age-1024` for every path.

Before opening a PR:

- create a focused branch from `master`;
- run `npm run check` and `git diff --check`;
- describe the user problem, contract or UI change, verification commands, and compatibility impact;
- disclose any security or side-effect implications;
- update English and Chinese documentation for user-facing behavior.

The owner may request changes, squash commits, or decline a proposal. Passing CI is required but does not replace owner review. See [`docs/REVIEW_POLICY.md`](docs/REVIEW_POLICY.md).
