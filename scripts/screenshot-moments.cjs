// Current equivalents of the screenshot rows on Figma's "Fit Finish Notes".
// Actions use production click, keyboard and pointer handlers, not fabricated UI.
const walkthroughs = {
  'quantum-vs-classical': async ({ wait, click, key, swipe, sleep, shot, popup }) => {
    await shot('principles')
    await click('[data-qvc-game="superposition"]')
    await wait('document.querySelector(".qvc-flip[data-state=\\"ready\\"]")')
    await shot('classical-coin')
    await swipe('.qvc-flip canvas')
    await wait('document.querySelector(".qvc-flip[data-state=\\"landed\\"]")')
    await shot('classical-result')
    await swipe('.qvc-flip canvas')
    await wait('document.querySelector(".qvc-flip[data-state=\\"bullet\\"]")')
    await shot('superposition', 100)
    await wait('document.querySelector(".qvc-flip[data-state=\\"landed\\"]")')
    await shot('quantum-result')
    await popup()
    await click('.kiosk-up-next-popup[data-showing="true"] [data-popup-go]')
    await wait('document.querySelector(".qvc-pair[data-state=\\"independent\\"]")')
    await shot('independent-coins')
    await click('.qvc-pair [data-action]')
    await wait('document.querySelector(".qvc-pair[data-state=\\"entangled\\"]")')
    await shot('entangled-coins')
    await click('.qvc-pair [data-action]')
    await wait('document.querySelector(".qvc-pair[data-state=\\"measured\\"]")')
    await shot('entangled-result')
    await popup()
    await click('.kiosk-up-next-popup[data-showing="true"] [data-popup-go]')
    await wait('document.querySelector(".qvc-interference canvas")')
    await shot('interference-intro')
    for (const [stage, name] of [
      ['first-lesson', 'sea-of-probabilities'],
      ['second-source', 'second-wave-source'],
      ['second-lesson', 'constructive-interference'],
      ['third-lesson', 'destructive-interference'],
      ['field-sequence', 'add-more-waves']
    ]) {
      await key('.qvc-interference canvas', 'Enter')
      await wait(`document.querySelector('.qvc-interference[data-stage="${stage}"]')`)
      await shot(name, 1800)
    }
    for (let i = 0; i < 3; i++) {
      await key('.qvc-interference canvas', 'Enter')
      await sleep(800)
    }
    await wait('document.querySelector(".qvc-interference[data-outcome=\\"true\\"]")')
    await shot('interference-finale')
    await key('.qvc-interference canvas', 'Enter')
    await popup()
  },
  'states-of-matter': async ({ run, wait, shot, popup }) => {
    await wait('document.querySelector(".som__range:not(:disabled)")')
    for (const [frame, phase] of [[0, 'solid'], [150, 'liquid'], [250, 'gas'], [399, 'topoconductor']]) {
      await run(`(() => {
        const range = document.querySelector('.som__range');
        range.value = ${frame};
        range.dispatchEvent(new Event('input', { bubbles: true }));
        range.dispatchEvent(new Event('change', { bubbles: true }));
      })()`)
      await wait(`document.querySelector('.som[data-phase="${phase}"]')`)
      await shot(phase, 1400)
    }
    await popup()
  },
  'qubit-explorer': async ({ wait, click, shot, popup }) => {
    await wait('document.querySelector("[data-qe-continue]:not([hidden]):not(:disabled)")')
    await shot('two-materials')
    for (const name of ['superconductor', 'semiconductor', 'build-topoconductor']) {
      await click('[data-qe-continue]')
      await shot(name, 1600)
      await wait('document.querySelector("[data-qe-continue]:not([hidden]):not(:disabled)")')
    }
    await click('[data-qe-continue]')
    await wait('document.querySelector("[data-qe-root][data-end-screen]")')
    await shot('materials-joined', 100)
    await wait('document.querySelector("[data-qe-root][data-phase=\\"complete\\"]")')
    await shot('topoconductor', 200)
    await popup()
  },
  'protecting-information': async ({ run, wait, key, shot, popup }) => {
    await wait('document.querySelector(".pqi.is-revealed")')
    await shot('untuned-device')
    const parameters = await run(`import('/js/modules/protecting-information/protecting-information-state.js')
      .then(m => Object.values(m.PROTECTION_PARAMETERS).map(p => ({
        id: p.id, steps: Math.round((p.targetArc.startDeg + p.targetArc.endDeg) / 2 / 360 / 0.025)
      })))`)
    for (const parameter of parameters) {
      const selector = `[data-pqi-dial="${parameter.id}"]`
      await run(`document.querySelector(${JSON.stringify(selector)}).focus()`)
      await shot(`tune-${parameter.id}`)
      for (let i = 0; i < parameter.steps; i++) await key(selector, 'ArrowUp')
      await wait(`document.querySelector('[data-pqi-dial="${parameter.id}"][data-tuned="true"]')`)
    }
    await wait('document.querySelector(".pqi[data-complete=\\"true\\"]")')
    await shot('topoconductor-activated')
    await popup()
  },
  'build-nanowire': async ({ run, wait, click, key, sleep, shot, popup }) => {
    await wait('document.querySelector("[data-nw-action=\\"start\\"]:not([hidden])")')
    await shot('single-atom')
    await click('[data-nw-action="start"]')
    await wait('document.querySelector(".nw[data-phase=\\"ready\\"]")')
    await shot('why-so-precise')
    await key('[data-nw-experience]', 'ArrowDown')
    await wait('document.querySelector(".nw[data-phase=\\"inspect\\"]")')
    await shot('find-the-defect')
    // Sweep the real keyboard-accessible loupe, stopping as soon as it locks.
    await run(`(() => {
      const loupe = document.querySelector('[data-nw-loupe]');
      for (let i = 0; i < 70; i++) for (const key of ['ArrowLeft', 'ArrowUp'])
        loupe.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    })()`)
    for (let row = 0; row < 70; row++) {
      const found = await run(`(() => {
        const root = document.querySelector('[data-nw-root]');
        const loupe = document.querySelector('[data-nw-loupe]');
        for (let i = 0; i < 65 && root.dataset.phase === 'inspect'; i++)
          loupe.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(row % 2 ? 'ArrowLeft' : 'ArrowRight')}, bubbles: true }));
        loupe.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        return root.dataset.phase !== 'inspect';
      })()`)
      if (found) break
      await sleep(16)
    }
    await wait('document.querySelector(".nw__found:not([hidden])")')
    await shot('defect-found', 100)
    await wait('document.querySelector(".nw__corrected:not([hidden])")')
    await shot('defect-corrected', 100)
    await wait('document.querySelector(".nw[data-complete=\\"true\\"]")')
    await shot('every-atom-in-place', 200)
    await popup()
  },
  'build-majorana-2': async ({ wait, click, sleep, shot, popup }) => {
    await wait('document.querySelector("[data-majorana-action=\\"start\\"]:not(:disabled)")')
    await shot('majorana-overview')
    const enterBuild = async record => {
      await click('[data-majorana-action="start"]')
      await wait('document.querySelector("[data-majorana-action=\\"next-pathways\\"]:not([hidden])")')
      if (record) await shot('components')
      await click('[data-majorana-action="next-pathways"]')
      await wait('document.querySelector("[data-majorana-action=\\"next-build\\"]:not([hidden])")')
      if (record) await shot('quantum-information-channels')
      await click('[data-majorana-action="next-build"]')
      await wait('document.querySelector("[data-majorana-root][data-current-view=\\"build\\"]:not([data-section-transition])")')
      await sleep(1800)
    }
    await enterBuild(true)
    await shot('missing-components')
    await click('[data-build-part="qpu-stack"]')
    await sleep(1200)
    await shot('qpu-needs-instructions')
    await click('[data-build-part="cryo-cmos"]')
    await wait('document.querySelector("[data-majorana-action=\\"finish\\"]:not([hidden])")')
    await shot('complete-processing-module')
    await click('[data-majorana-action="finish"]')
    await popup()
    await click('.kiosk-up-next-popup[data-showing="true"] [data-popup-close]')
    await wait('!document.querySelector(".kiosk-up-next-popup:not([hidden])")')
    await click('[data-majorana-action="restart"]')
    await enterBuild(false)
    await click('[data-build-part="cryo-cmos"]')
    await sleep(1200)
    await shot('alternate-cryo-needs-quantum-hardware')
  },
  'measurement-based': async ({ run, wait, click, shot, popup }) => {
    const steps = await run(`import('/js/modules/measurement-based/story-state.js')
      .then(m => m.MEASUREMENT_STORY_STEPS.map(s => s.id))`)
    for (let i = 0; i < steps.length; i++) {
      if (i) await click('[data-mbqc-next]')
      await wait(`document.querySelector('.mbqc[data-phase="stable"][data-step="${steps[i]}"]')`)
      await shot(steps[i], 1000)
    }
    await popup()
  },
  nanoscale: async ({ wait, key, shot, popup }) => {
    const names = ['exploring-nanoscale', 'cryostat', 'majorana-2', 'qubit-chip', 'qubit-array', 'nanowire', 'built-to-scale']
    for (let stop = 0; stop < names.length; stop++) {
      if (stop) await key('[data-nz-root]', 'ArrowUp')
      await wait(`document.querySelector('.nz[data-stop="${stop}"]')`)
      await shot(names[stop], stop === 6 ? 2200 : 1400)
    }
    await popup()
  },
  'quantum-platform': async ({ run, wait, click, shot, popup }) => {
    const steps = await run(`import('/js/modules/quantum-platform/stack.js').then(m => m.STEP_IDS)`)
    for (let i = 0; i < steps.length; i++) {
      if (i) await click('[data-qp-advance]')
      await wait(`document.querySelector('[data-qp-step="${steps[i]}"]')`)
      await shot(steps[i], 1000)
    }
    await popup()
  }
}

module.exports = { walkthroughs }
