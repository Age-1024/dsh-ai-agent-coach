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

Describe the user problem, the contract or UI change, verification commands, and any compatibility impact.
