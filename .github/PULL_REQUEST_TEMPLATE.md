## What and why

<!-- What does this change, and what problem does it solve? -->

## Checklist

- [ ] `npm run lint` and `npm test` pass
- [ ] New step patterns and lint rules have tests for both "matches" and "does not match"
- [ ] `node scripts/build-examples.js` re-run if output changed (commit the diff)
- [ ] `node scripts/build-examples.js --run` re-run if the demo app or runner changed (needs Playwright)
- [ ] Engine changes stay browser-safe (no `node:` imports in `src/` outside `src/node/`)
- [ ] README tables / CHANGELOG updated if behaviour changed
