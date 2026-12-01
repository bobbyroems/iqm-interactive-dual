# Dark mode research and scope

## Summary

Adding application-wide light/dark themes is a medium-sized visual and engineering change, not just a toggle. The shared UI provides a good foundation, but individual modules contain their own light backgrounds, gradients, and text colors.

This document records the agreed behavior and proposed scope. Implementation has not started.

## Agreed behavior

- **Light:** preserve the existing appearance.
- **Dark:** deep navy/charcoal with the current blue, teal, and purple accents.
- Place the toggle inside the existing settings cog.
- Preserve the choice across navigation and idle return, but reset to light on app restart.
- Apply changes immediately without resetting interactions, playback, or progress.
- Adapt backgrounds and overlays throughout; preserve object/material colors unless readability requires changes.

## Work required

### 1. Theme foundation

Extend the existing [color tokens](../src/styles/tokens.css) into coordinated light/dark palettes covering text, surfaces, borders, translucent panels, shadows, and interaction states.

Keep brand colors separate from interface roles so dark mode does not accidentally recolor educational content.

### 2. Toggle and application state

Add an accessible Light/Dark segmented control to the [existing settings panel](../src/js/core/kiosk-settings.js).

Maintain one application-wide, session-only theme state. Newly opened modules should inherit it automatically, while active modules update without remounting.

### 3. Shared interface

Theme the attract screen, both menu layouts, headers, navigation, settings, tooltips, explainers, up-next prompts, and loading/error states.

Review logos, image-based icons, and translucent surfaces individually rather than applying a blanket inversion filter.

### 4. All nine interactive modules

The current [module registry](../src/js/modules/module-registry.js) contains nine experiences.

Each needs a visual pass through its introductory, interactive, and completion states. Some already have local color variables; others have hard-coded light treatments. For example, [Protection of quantum information](../src/js/modules/protecting-information/protecting-information.css) includes multistop backgrounds that change with temperature.

Review canvas/WebGL scenes and media compositing for pale backgrounds, disappearing edges, baked-in shadows, and mismatched transitions. Scene-specific adaptation is the largest uncertainty.

### 5. Quality assurance

"No loss of quality" should mean:

- Light mode remains visually unchanged.
- Text, controls, diagrams, and instructional cues remain readable.
- No unintended white flashes or mismatched backgrounds.
- Theme switching preserves active experience state.
- No noticeable performance degradation.
- Both themes pass screenshot review and touch testing on the target 4K portrait kiosk.

Add focused theme-state tests alongside visual and runtime checks.

## Recommended delivery approach

1. **Approve a representative dark-mode slice:** attract/menu, settings, and one visually complex module.
2. **Roll out across all nine modules**, using that approved visual language.
3. **Run full visual and kiosk regression checks.**

## Preliminary effort

Roughly 1-2 engineering weeks, plus design review time, assuming most existing media works on dark backgrounds.

Replacement artwork or substantial scene-lighting adjustments could extend that estimate. The representative slice should establish a firmer estimate.
