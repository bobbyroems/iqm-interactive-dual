# Branch review status - December 14, 2026

Reviewed branch `a11y-ctrls` at `9dd0d4c`: five commits compared with the
merge base with `origin/main`.

## Findings

### 1. [P2] Height switching drops keyboard focus with normal motion

Location: [module-control-height.js](src/js/core/module-control-height.js), line 47.

Disabling the focused button during the 300 ms transition moves focus to
`BODY`; re-enabling it does not restore focus. Reproduced by focusing
**Lower controls** and pressing Space with normal motion enabled. Keyboard
users lose their place and cannot immediately activate **Raise controls**.

The layout harness misses this because its focus-retention assertion runs
with reduced motion enabled.

Recommendation: use an activation guard that preserves focus, and test keyboard
activation under normal motion.

### 2. [P2] Invalid module filters produce a false-green layout check

Location: [check-module-controls.cjs](scripts/check-module-controls.cjs), line 119.

Running:

```text
npm run check:module-controls -- --only not-a-module
```

exits successfully and reports `PASS: 0 module layouts`. Mixed valid/invalid
selections also silently omit unknown IDs.

Recommendation: validate every requested ID and reject empty selections before
running checks.

## Maintainability concern

Location: [module-controls.css](src/styles/module-controls.css), line 184 and
other module-specific overrides.

The shared stylesheet introduces many module-specific absolute-position
overrides, including changes to the default raised layout. This creates a
second source of layout truth outside each module's stylesheet.

Recommendation: keep shared movement/chrome rules here, but consider colocating
module-specific geometry and exposing offsets through CSS variables.

## Validation

- `npm run check` passed: 57 tests, syntax, camera and asset checks.
- `npm run check:module-controls` passed for all nine modules.
- `npm run build:renderer` passed.
- Quantum Platform screenshot walkthrough passed in both control positions.
- Other screenshot walkthroughs were not exercised.
- No source files were changed during the review.

The findings above remain open; passing checks do not cover the reproduced
normal-motion focus loss or reject invalid layout-check selections.
