# PR draft — dependency updates (cycle 11, 2026-12-23T05:43:45.667Z)

Prepared by the Night Shift Fixer agent. **Not applied, not merged — needs human approval.**

## Safe updates (patch/minor)

- `lodash` 4.17.20 → 4.18.1 (minor) — `npm install lodash@4.18.1`
- `debug` 4.3.1 → 4.4.3 (minor) — `npm install debug@4.4.3`

## Held back (major — needs a human decision)

- `express` 4.17.1 → 5.3.0 (major)

## Tech-debt markers for Tirion / a human

- TODO src/index.js:1 replace lodash with native helpers where possible [addressed in future PR] [DONE: acknowledged]
- FIXME src/index.js:2 this greeting ignores locales [tech debt acknowledged] [DONE: acknowledged]
