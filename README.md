# IQM Interactive Kiosk

Application scaffold for the IQM touchscreen experience described in the Microsoft Quantum module brief.

The project deliberately reuses the reliable platform choices from the previous Quantum Kiosk—Electron, Vite and a fixed portrait design canvas—without copying its content, assets or tightly coupled interaction code.

## Target hardware

- 55-inch Elo 4K PCAP touchscreen
- Portrait output: 2160 × 3840
- Windows 11 Enterprise, or Windows Pro for a supervised event session
- Offline-first runtime

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

## Start developing

```bash
nvm use
npm install
npm run dev
```

Development mode opens a resizable 9:16 Electron window. It starts at port 5173 and automatically advances to the next available port when that port is occupied. The UI is always laid out on a logical 2160 × 3840 canvas and scaled to fit the window, so the same coordinates are used in development and on the physical kiosk.

On the module selection carousel, Raise/Lower controls also trigger a short,
direction-aware vertical bob of the hero artwork after a 100 ms delay. It overlaps
the 300 ms control move and runs for 800 ms (900 ms including the delay), without
moving card text or background grids.
The response is disabled when the system requests reduced motion.

## Useful commands

```bash
npm run dev             # Vite + resizable Electron development window
npm run build           # Syntax checks and renderer build
npm run preview         # Built renderer in a safe window
npm run preview:kiosk   # Local fullscreen preview; Ctrl+Shift+Q exits
npm run package:win     # Production Windows NSIS application installer
npm run package:win:kiosk # Complete client ZIP with one-click install/update
npm run package:win:pro # Windows Pro event ZIP: fullscreen + Explorer/session control
npm run package:win:review # Portable Windows EXE (windowed 9:16 review build)
npm run check:module-controls # Headless raised/lowered module layout checks
npm run capture:screenshots # Capture key moments in all nine modules
```

## Screenshot collections

Run `npm run capture:screenshots` from the repository root. It starts its own
hidden Electron window and local Vite server, walks the real interactions, and
closes both when finished. It does not need an already-running app or a build.
Each run saves **1080 x 1920 PNGs only** under
`screenshots/<timestamp>/<module-id>/`, with ordered descriptive filenames ending
in `--raised.png` or `--lowered.png`. The attract screen and each module's menu
card are captured once. Generated collections are ignored by Git.

The walkthroughs follow the screenshot rows on Figma's
[Fit Finish Notes](https://www.figma.com/design/WfzkfkKOA0Gy3RGHQgIr25/-INTERNAL--IQM-Modules?node-id=2720-318):
principles and their outcomes, matter phases, material explanations and joining,
device tuning, atom assembly and defect repair, Majorana assembly, computation
steps, nanoscale zoom stops, and completion popups. Quantum Platform adds its
overview, every stack layer, and completion. Captures show the **current app**,
not the old reference artwork or annotations. Removed/revised copy-only screens
use the current story steps; the duplicate principles reference is captured once.
Animations and random outcomes remain live, so poses and coin results may vary.

```bash
npm run capture:screenshots -- --only states-of-matter,quantum-platform
npm run capture:screenshots -- --only build-majorana-2 --position lowered
npm run capture:screenshots -- --out "C:\kiosk-review"
npm run capture:screenshots -- --help
```

The default is all modules in both control positions. `--out` selects a parent
directory; a new timestamped folder is always created. Allow several minutes for
the full collection. Captures use an isolated temporary profile, default
settings, and block external requests (including analytics); they do not alter
your running kiosk or preferences. The temporary profile/cache is removed on exit.
An unreachable step stops the command with a nonzero exit code and identifies
the failing moment; completed PNGs remain for diagnosis. Rerun a module with
`--only` after resolving the failure. Walkthroughs and moment names live in
`scripts/screenshot-moments.cjs`; update the affected action/readiness predicate
when the experience changes.

`package:win:review` creates a single, no-install EXE in `build/review/`. It
opens the production renderer in a resizable window on the primary display,
keeps the 2160 × 3840 (9:16) aspect ratio and uses ten-minute review idle
timeouts for both return stages. The normal close button and Escape navigation
remain available.

`package:win` creates the raw NSIS application installer.
`package:win:pro` creates `build/pro-event/IQM-Kiosk-Windows-Pro-Event-<version>-x64.zip`.
Extract it, run `01-CONFIGURE-WINDOWS.cmd`, restart Windows, and run
`02-START-KIOSK.cmd` normally. It opens the full-screen app, stops Explorer in
that session, filters common desktop shortcuts and restores Explorer on service
exit (Ctrl+Shift+Q followed by the PIN set during Configure). App exits trigger
relaunches; repeated failures or supervisor failure leave the recovery screen.
The Pro setup has its own reversible settings backup and does not use Shell Launcher, create accounts or auto-logon.
See [the Polish operator instructions](deployment/windows-pro/README.txt) and
[the implementation and validation notes](docs/WINDOWS-PRO-EVENT-SETUP.md).

`package:win:kiosk` additionally creates a transferable production ZIP with
top-level install/update and full-removal launchers. `START-IQM-KIOSK-SETUP.cmd`
handles clean installation, recoverable updates, smoke testing and Windows kiosk
verification. `UNINSTALL-IQM-KIOSK.cmd` restores the captured pre-deployment
Windows state and moves the installed application into a protected recovery
archive. The installed application starts in Electron kiosk mode by default. The review EXE can still
be forced fullscreen with `--kiosk`, and the production EXE can be manually
opened with `--windowed` when needed.

Client-kit packaging refuses a dirty Git working tree. Use
`package:win:kiosk-kit:test` only to exercise the installer workflow locally
before its source changes are committed.

Build and smoke-test the final artifacts on Windows. An unsigned internal build
can trigger Microsoft Defender SmartScreen; client-facing distribution should
use an Authenticode signing certificate. Electron fullscreen is only the
application layer—Windows 11 Enterprise must also be configured with Shell
Launcher and the relevant lockdown policies before deployment. See
[docs/WINDOWS-KIOSK-SETUP.md](docs/WINDOWS-KIOSK-SETUP.md).

The Electron window and all Windows builds use `electron/icon.ico` (the Bloch
sphere icon). After replacing it, restart the app for the window icon and rebuild
the Windows packages for executable and installer icons.

The source for the generated Windows deployment kit lives in
`deployment/windows/`. Its support tools enable Shell Launcher v2, automatic
sign-in, edge-swipe lockdown, Keyboard Filter and event-safe power settings.
No Node.js installation, Git checkout or manual PowerShell commands are needed
on the kiosk PC.

## Current implementation

The renderer already provides:

- reachable controls on attract, module selection, and in all nine modules:
  **Lower controls** at the bottom moves
  the utility header and module bar down; **Raise controls** at the top restores
  them. Content moves with the layout, with descriptions near the interactions.
  Lowered layouts keep backgrounds continuous in Protecting Information and
  Majorana 2; Nanoscale removes the scene's old top-navbar inset and keeps its
  scale annotations aligned with the artwork.
  States of Matter extends its raised media and frost frame to the bottom edge
  without changing the lowered layout, repainting the frost during height
  transitions so it stays visible.
  Attract and module selection move their artwork, copy, and interactions together;
  the Center menu uses a smaller shift to keep pagination above the lowered header.
  The choice survives module changes, module restarts, and manual return to start,
  and resets after inactivity, including on the attract screen.
  Switching preserves progress and playback, takes 300 ms, and is instant with
  reduced motion enabled. Both buttons support touch and keyboard focus.
  Quantum vs Classical submodule handoffs slide the module bar and numbered
  navigation out toward the nearest edge, then back in: up when raised, down
  when lowered. Its Interference playfield fills the screen in both positions
  while the instructional cards follow the control height;
- an attract screen;
- a menu generated from the seven built modules in the IQM brief;
- a real lazy-loaded module host with abortable lifecycle and recoverable errors;
- Module 03, **States of Matter**, using the supplied 300-frame 4K video with
  full-screen touch scrubbing, timeline scrubbing and Solid/Liquid/Gas copy;
- Module 05, **Protecting quantum information**, using the supplied 3D device
  with three independent parameter dials, runtime electron behavior and a
  protected-state success sequence;
- Module 07, **Build a Majorana 2**, using the supplied 3D model and HDR lighting
  for Components, Pathways and a validated two-part drag-and-drop build;
- home and back navigation;
- a two-stage idle return that moves an abandoned module to the menu, then the
  menu to the attract screen;
- touch-safe defaults and blocked browser gestures;
- fixed-canvas scaling for the 4K portrait display;
- a settings cog in the bottom-right corner holding volume, menu layout, up-next
  visibility and persisted module/menu idle-return controls;
- a small development HUD showing the active scale, off unless
  `development.showHud` is switched on.

The attract screen and module menu remain structural UI. All seven registered
modules are lazy-loaded interactive experiences; Modules 03, 05 and 07 use their
supplied reference media and production 3D assets. Module 08, "From quantum
signal to readout", has been dropped from the carousel — it never received design
or production assets, and shipping it as a concept placeholder ended the menu on
an unexplained abstract sphere.

## Analytics

The renderer loads Microsoft Clarity project `yq1mx1084q` through the local
`src/js/clarity.js` module. Analytics requires internet access; a failed script
load logs a warning without blocking the offline-first kiosk.

The CSP permits HTTPS scripts from `*.clarity.ms` and connections/images from
`*.clarity.ms` and `c.bing.com`, covering Clarity's load-balanced endpoints.
It does not permit inline scripts or broaden `default-src`. See
[Clarity's CSP requirements](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-csp).

## Project structure

```text
config/
  kiosk.config.json       Runtime display, canvas and timeout settings
electron/
  main.cjs                Window lifecycle, display selection and recovery
  preload.cjs             Read-only runtime bridge for the renderer
src/
  index.html              Three top-level application screens
  js/
    app.js                Application orchestration
    core/                 Scaling, navigation and idle management
    modules/              Registry plus isolated module implementations
  styles/                 Design tokens, reset and application shell
public/assets/             Local video, 3D, HDR and exported Figma UI assets
scripts/                   Validation and reproducible GLB optimization
deployment/windows/        Double-click Windows production and recovery tools
docs/                     Deployment and architecture notes
```

## Module lifecycle

Each interactive module is registered in `src/js/modules/module-registry.js` and
exports the same small boundary:

```js
export function mount(container, { signal, onActivity, navigate }) {
  // Create the interaction and bind abortable listeners.
  return () => {
    // Stop media/RAF, release WebGL and remove listeners.
  }
}
```

Give every new interaction its own directory:

```text
src/js/modules/build-nanowire/
  index.js
  styles.css
  assets/
```

Keep state and cleanup inside the module. Large Three.js scenes and assets are
loaded only when the user opens the relevant experience.

See [docs/ASSET-PRODUCTION-NOTES.md](docs/ASSET-PRODUCTION-NOTES.md) before
replacing the optimized Majorana asset or preparing the Windows package.

## Runtime configuration

Edit `config/kiosk.config.json` to change:

- the logical design resolution;
- preferred display label or index;
- development window size;
- whether the development HUD is drawn (`development.showHud`, off by default);
- development and production module-to-menu (`idleReturnToMenuMs`) and
  menu-to-home (`idleReturnToHomeMs`) timeouts;
- the Electron window background.

For multi-display staging, environment overrides are also supported:

- `KIOSK_DISPLAY_ID`
- `KIOSK_DISPLAY_INDEX`
- `KIOSK_DISPLAY_LABEL`
