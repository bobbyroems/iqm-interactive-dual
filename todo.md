# TODO

- [ ] Fix the welcome CTA pointer remaining visible when pressed (`src/styles/app.css:3083-3086`). Pausing the animation does not let `opacity: 0` override its animated opacity, so the hand can freeze onscreen instead of hiding. Verify that pressing while the hand is visible hides it immediately.

## Feedback administration

Keep visitor settings limited to **Enable feedback**. Evaluate these alternatives
before restoring prompt timing, statistics, CSV export or response deletion:

- [ ] Consider a separate operator screen unlocked by staff credentials or a PIN,
  with automatic relocking after inactivity.
- [ ] Consider a maintenance mode available only when staff launch the kiosk.
- [ ] Consider an authenticated dashboard for centralized reporting, only if
  uploading feedback is approved. The current implementation stores feedback
  locally and does not upload it.
- [ ] Choose an access-control approach before implementing the operator UI.
  Hidden gestures and client-side UI gates alone are not authorization boundaries;
  IndexedDB remains accessible to anyone with browser-profile or developer-tools
  access. Account for browser and Electron deployment constraints.
