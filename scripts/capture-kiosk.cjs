const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const WIDTH = 1080
const HEIGHT = 1920
const ROOT = path.resolve(__dirname, '..')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Ordered like the supplied Figma overview, using current app states rather
// than reproducing obsolete frames or the design board's red annotations.
const GROUPS = [
  { id: 'shell', title: 'Start', screens: [
    ['attract', 'Touch to explore']
  ] },
  { id: 'quantum-vs-classical', title: '01 - What makes quantum different?', screens: [
    ['menu', 'Module selection'],
    ['principles', 'Three quantum principles'],
    ['coin-ready', 'Superposition - regular coin'],
    ['coin-classical', 'Superposition - classical result / qubit explanation'],
    ['coin-superposition', 'Superposition - both possibilities'],
    ['coin-measured', 'Superposition - measured result'],
    ['coin-next', 'Up next - entanglement'],
    ['pair-independent', 'Entanglement - independent coins'],
    ['pair-entangled', 'Entanglement - linked coins'],
    ['pair-measured', 'Entanglement - measured pair'],
    ['pair-next', 'Up next - interference'],
    ['wave-source', 'Interference - first source'],
    ['wave-one', 'Interference - wave lesson'],
    ['wave-two', 'Interference - second source'],
    ['wave-constructive', 'Interference - constructive'],
    ['wave-destructive', 'Interference - destructive'],
    ['wave-field', 'Interference - field sequence'],
    ['wave-outcome', 'Interference - outcome'],
    ['next', 'Up next - states of matter']
  ] },
  { id: 'states-of-matter', title: '02 - A new state of matter', screens: [
    ['menu', 'Module selection'],
    ['solid', 'Solid'],
    ['liquid', 'Liquid'],
    ['gas', 'Gas'],
    ['topoconductor', 'Topoconductor'],
    ['next', 'Up next - build a topoconductor']
  ] },
  { id: 'qubit-explorer', title: '03 - Build a topoconductor', screens: [
    ['menu', 'Module selection'],
    ['intro', 'Two materials, one new state'],
    ['superconductor', 'Superconductor'],
    ['semiconductor', 'Semiconductor'],
    ['combine', 'Bring the materials together'],
    ['result', 'Combined materials'],
    ['named', 'Topoconductor - a new state of matter'],
    ['conditions', 'The right conditions'],
    ['next', 'Up next - protecting information']
  ] },
  { id: 'protecting-information', title: '04 - Protection of quantum information', screens: [
    ['menu', 'Module selection'],
    ['intro', 'Adjust all three conditions'],
    ['temperature', 'Temperature tuned'],
    ['voltage', 'Voltage tuned'],
    ['magnetic', 'Magnetic field'],
    ['activated', 'Topoconductor activated'],
    ['next', 'Up next - build a qubit']
  ] },
  { id: 'build-nanowire', title: '05 - Build a qubit', screens: [
    ['menu', 'Module selection'],
    ['atom', 'Start with an atom'],
    ['ready', 'Build atom by atom'],
    ['inspect', 'Find the defect'],
    ['targeted', 'Defect found'],
    ['repaired', 'Defect fixed'],
    ['finale', 'Every atom in place'],
    ['next', 'Up next - Majorana 2']
  ] },
  { id: 'build-majorana-2', title: '06 - Build a Majorana 2', screens: [
    ['menu', 'Module selection'],
    ['intro', 'Majorana 2'],
    ['components', 'Quantum processing module components'],
    ['build', 'Place the missing components'],
    ['qpu', 'QPU stack placed'],
    ['complete', 'Quantum processing module complete'],
    ['pathways', 'Quantum information channels'],
    ['next', 'Up next - computing with topological qubits']
  ] },
  { id: 'measurement-based', title: '07 - Computing with topological qubits', screens: [
    ['menu', 'Module selection'],
    ['opening', 'Opening'],
    ['measurement-pair', 'Measurement pair'],
    ['measurement-sequence', 'Measurement sequence'],
    ['protected-information', 'Protected information'],
    ['built-for-scale', 'Built for scale'],
    ['next', 'Up next - nanoscale']
  ] },
  { id: 'nanoscale', title: '08 - The scale of topological qubits', screens: [
    ['menu', 'Module selection'],
    ['splash', 'Exploring the nanoscale'],
    ['cryostat', 'Cryostat'],
    ['majorana', 'Majorana 2'],
    ['chip', 'Qubit chip / array'],
    ['array', 'Qubit array - microscope view'],
    ['nanowire', 'Nanowire'],
    ['scale', 'Scale without bulk'],
    ['next', 'Up next - Microsoft Quantum Platform']
  ] }
]

const REFERENCE_NOTES = [
  'Selection follows the supplied kiosk-screens-all.png design overview, not a pixel-comparison baseline.',
  'Captures use the current app, including current copy, artwork, navigation and module order. Design annotations are not included.',
  'Module 03 tuning is automatic; its result, named material and conditions readings replace the older dial frames.',
  'Module 06 components, build placements and pathways cover the corresponding design states in the current flow.',
  'Module 07 now has five settled story steps rather than a separate capture for every video transition.',
  'Module 08 has one scale finale. The red-bordered placeholder in the reference is not a visitor screen and is excluded.',
  'The current route continues from Module 08 to Module 09. Its actual Up next card is captured; Module 09 itself is outside the reference.',
  'Animated and randomized scenes are representative frames, not deterministic visual-regression baselines.'
]

function parseArgs(args) {
  let only
  let help = false
  let list = false
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--help') help = true
    else if (arg === '--list') list = true
    else if (arg === '--only' || arg.startsWith('--only=')) {
      if (only) throw new Error('--only may be supplied once')
      const value = arg === '--only' ? args[++index] : arg.slice('--only='.length)
      if (!value || value.startsWith('--')) throw new Error('--only requires comma-separated module IDs')
      only = value.split(',')
      for (const id of only) {
        if (!GROUPS.some(group => group.id === id)) throw new Error(`Unknown capture group: ${id}`)
      }
    } else throw new Error(`Unknown argument: ${arg}`)
  }
  return { help, list, groups: GROUPS.filter(group => !only || only.includes(group.id)) }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character])
}

function renderReport(manifest) {
  const sections = manifest.groups.map(group => {
    const figures = group.screens.map(screen => {
      const caption = `${screen.id} - ${screen.title}`
      return `<figure>${screen.file
        ? `<a href="${escapeHtml(screen.file)}"><img src="${escapeHtml(screen.file)}" width="${WIDTH}" height="${HEIGHT}" loading="lazy" alt="${escapeHtml(caption)}"></a>`
        : '<div class="missing">Not captured</div>'}<figcaption>${escapeHtml(caption)}</figcaption></figure>`
    }).join('\n')
    return `<section><h2>${escapeHtml(group.title)}</h2><div class="grid">${figures}</div></section>`
  }).join('\n')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>IQM kiosk screenshots</title><style>
body{font:16px system-ui,sans-serif;background:#191919;color:#eee;margin:32px}
h1{margin-bottom:8px}a{color:inherit}.status{font-weight:700}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:20px}
figure{margin:0}img{display:block;width:100%;height:auto;background:white}
figcaption{font-size:13px;margin:8px 0 24px;overflow-wrap:anywhere}
.missing{aspect-ratio:9/16;background:#333;display:grid;place-items:center}
section{margin-top:40px}pre{white-space:pre-wrap;color:#ffb4b4}
</style></head><body><h1>IQM kiosk screenshots</h1>
<p>${escapeHtml(manifest.startedAt)} | ${WIDTH} x ${HEIGHT} PNG | <span class="status">${escapeHtml(manifest.status)}</span></p>
<p><a href="manifest.json">Capture manifest</a></p>
<details><summary>Reference mapping and limitations</summary><ul>${REFERENCE_NOTES.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul></details>
${manifest.errors.map(error => `<pre>${escapeHtml(error)}</pre>`).join('\n')}
${sections}</body></html>`
}

async function captureKiosk(groups) {
  const { app, BrowserWindow } = require('electron')
  const output = path.join(ROOT, 'screenshots', new Date().toISOString().replace(/[:.]/g, '-'))
  fs.mkdirSync(output, { recursive: true })
  const profile = process.env.IQM_SCREENSHOT_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(), 'iqm-screenshots-'))
  app.setPath('userData', profile)
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  // Finish report/server cleanup and explicitly propagate failure after the
  // offscreen window closes, instead of Electron's default successful quit.
  app.on('window-all-closed', () => {})
  let server
  let win
  let activeGroup
  let activeScreen
  const faults = []
  const manifest = {
    startedAt: new Date().toISOString(), status: 'running',
    width: WIDTH, height: HEIGHT, referenceNotes: REFERENCE_NOTES,
    groups: groups.map(group => ({
      id: group.id, title: group.title,
      screens: group.screens.map(([id, title]) => ({ id, title }))
    })),
    errors: [], diagnostics: faults
  }
  const save = () => {
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
    fs.writeFileSync(path.join(output, 'index.html'), renderReport(manifest))
  }
  save()
  console.log(`Screenshots: ${output}`)
  const deadline = setTimeout(() => {
    manifest.status = 'failed'
    manifest.errors.push(`Capture exceeded 20 minutes at ${activeGroup?.id || 'startup'}/${activeScreen || 'startup'}`)
    manifest.finishedAt = new Date().toISOString()
    save()
    console.error(manifest.errors.at(-1))
    app.exit(1)
  }, 20 * 60 * 1000)

  try {
    await app.whenReady()
    const { createServer } = await import('vite')
    server = await createServer({
      configFile: path.join(ROOT, 'vite.config.js'),
      root: path.join(ROOT, 'src'),
      publicDir: path.join(ROOT, 'public'),
      server: { host: '127.0.0.1', port: 0, strictPort: false, open: false }
    })
    await server.listen()
    win = new BrowserWindow({
      width: WIDTH, height: HEIGHT, useContentSize: true, show: false,
      webPreferences: {
        offscreen: true, backgroundThrottling: false,
        contextIsolation: true, nodeIntegration: false, sandbox: true
      }
    })
    const page = win.webContents
    page.setAudioMuted(true)
    page.on('console-message', event => {
      if (event.level === 'error') faults.push(event.message)
    })
    page.on('render-process-gone', (_event, details) => {
      manifest.status = 'failed'
      manifest.errors.push(`Screenshot renderer exited: ${details.reason}`)
      manifest.finishedAt = new Date().toISOString()
      save()
      console.error(manifest.errors.at(-1))
      app.exit(1)
    })
    await win.loadURL('about:blank')
    page.debugger.attach('1.3')
    await page.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false
    })
    // Keep analytics out of automated review sessions and restrict this process
    // to local app resources. No user's Electron profile is reused.
    page.session.webRequest.onBeforeRequest((details, callback) => {
      const url = new URL(details.url)
      callback({ cancel: ['http:', 'https:'].includes(url.protocol) && url.hostname !== '127.0.0.1' })
    })
    const run = source => page.executeJavaScript(source, true)
    const wait = async (condition, timeout = 90000) => {
      const deadline = Date.now() + timeout
      while (Date.now() < deadline) {
        const error = await run(`document.querySelector('#module-host[data-module-state="error"]')?.textContent ||
          document.querySelector('[data-mbqc-root][data-media-state="error"]')?.textContent || ''`)
        if (error) throw new Error(`App error: ${error.trim()}`)
        if (await run(condition)) return
        await sleep(80)
      }
      throw new Error(`Timed out waiting for ${condition}`)
    }
    const exists = selector => `Boolean(document.querySelector(${JSON.stringify(selector)}))`
    const visible = selector => `Boolean(document.querySelector(${JSON.stringify(selector)})?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))`
    const click = async selector => {
      await wait(visible(selector))
      await wait(`!document.querySelector(${JSON.stringify(selector)}).disabled`)
      await run(`document.querySelector(${JSON.stringify(selector)}).click()`)
    }
    const key = async (selector, value, count = 1) => {
      await wait(exists(selector))
      await run(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        for (let i = 0; i < ${count}; i++) element.dispatchEvent(new KeyboardEvent('keydown', {
          key: ${JSON.stringify(value)}, bubbles: true, cancelable: true
        }));
      })()`)
    }
    const ready = async () => {
      await run('document.fonts.ready.then(() => true)')
      const mediaError = await run(`(() => {
        const visible = element => element.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
        const image = Array.from(document.images).find(image => visible(image) && image.complete && !image.naturalWidth);
        const video = Array.from(document.querySelectorAll('video')).find(video => visible(video) && video.error);
        return image ? 'Image failed to load: ' + image.currentSrc :
          video ? 'Video failed to load: ' + video.currentSrc + ' (' + video.error.message + ')' : '';
      })()`)
      if (mediaError) throw new Error(mediaError)
      await wait(`Array.from(document.querySelectorAll('img')).filter(image =>
        image.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && image.getBoundingClientRect().width > 0
      ).every(image => image.complete && image.naturalWidth > 0)`)
      await wait(`Array.from(document.querySelectorAll('video')).filter(video =>
        video.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
        video.getBoundingClientRect().width > 0 && video.currentSrc
      ).every(video => !video.error && video.readyState >= 2 && !video.seeking)`)
      await run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
    }
    const shot = async (id, condition, settle = 700) => {
      activeScreen = id
      const screen = activeGroup.screens.find(candidate => candidate.id === id)
      if (!screen || screen.file) throw new Error(`Unexpected or duplicate screenshot: ${activeGroup.id}/${id}`)
      if (condition) await wait(condition)
      await sleep(settle)
      await ready()
      // Recheck short-lived state predicates after media/layout have settled.
      if (condition && !await run(condition)) throw new Error(`State changed before capture: ${activeGroup.id}/${id}`)
      const image = await page.capturePage()
      const size = image.getSize()
      if (size.width !== WIDTH || size.height !== HEIGHT || image.isEmpty()) {
        throw new Error(`Invalid screenshot size: ${size.width} x ${size.height}`)
      }
      const file = `${String(manifest.groups.indexOf(activeGroup)).padStart(2, '0')}-${activeGroup.id}-${id}.png`
      fs.writeFileSync(path.join(output, file), image.toPNG())
      screen.file = file
      screen.capturedAt = new Date().toISOString()
      save()
      console.log(`  ${activeGroup.id}/${id}`)
    }
    const popup = (id = 'next') => shot(id, exists('.kiosk-up-next-popup[data-showing="true"]'), 800)
    const state = (selector, attribute, value) => exists(`${selector}[data-${attribute}="${value}"]`)
    const swipe = async selector => {
      await wait('!document.querySelector(".qvc.is-transitioning")')
      const point = await run(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
        return {x:r.x+r.width*.5,y:r.y+r.height*.35}; })()`)
      const target = await run(`document.elementFromPoint(${point.x}, ${point.y})?.tagName`)
      if (target !== 'CANVAS') throw new Error(`Swipe target is ${target}, not the game canvas`)
      const send = (type, x, y) => page.sendInputEvent({
        type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1
      })
      send('mouseDown', point.x, point.y)
      for (let step = 1; step <= 8; step += 1) {
        send('mouseMove', point.x, point.y - step * 25)
        await sleep(16)
      }
      send('mouseUp', point.x, point.y - 200)
    }
    const url = `http://127.0.0.1:${server.httpServer.address().port}`
    await win.loadURL(url)
    await wait('Boolean(window.__kioskApp)')
    // Retain the dev app handle but use kiosk rendering (no development dock).
    await run(`__kioskApp.runtime.isKiosk = true; document.body.classList.add('is-kiosk');
      __kioskApp.idleController.stop(); true`)

    const flows = {
      shell: async () => {
        await shot('attract', exists('[data-screen="attract"].is-active'), 1500)
      },
      'quantum-vs-classical': async () => {
        await shot('principles', state('.qvc', 'view', 'menu'), 1500)
        await click('[data-qvc-game="superposition"]')
        await shot('coin-ready', exists('.qvc-flip[data-state="ready"] canvas.is-ready'), 1000)
        await swipe('.qvc-flip canvas')
        await shot('coin-classical', state('.qvc-flip', 'stage', 'reframed'))
        await swipe('.qvc-flip canvas')
        await shot('coin-superposition', state('.qvc-flip', 'state', 'bullet'), 1000)
        await shot('coin-measured', state('.qvc-flip', 'stage', 'landed'))
        await popup('coin-next')
        await click('.kiosk-up-next-popup[data-showing="true"] [data-popup-go]')
        await shot('pair-independent', exists('.qvc-pair[data-state="independent"] canvas.is-ready'), 1000)
        await click('.qvc-pair [data-action]')
        await shot('pair-entangled', state('.qvc-pair', 'state', 'entangled'))
        await click('.qvc-pair [data-action]')
        await shot('pair-measured', state('.qvc-pair', 'state', 'measured'))
        await popup('pair-next')
        await click('.kiosk-up-next-popup[data-showing="true"] [data-popup-go]')
        const canvas = '.qvc-interference canvas'
        await shot('wave-source', exists('.qvc-interference[data-stage="first-source"] canvas.is-ready'), 1500)
        for (const [id, stage] of [
          ['wave-one', 'first-lesson'], ['wave-two', 'second-source'],
          ['wave-constructive', 'second-lesson'], ['wave-destructive', 'third-lesson'],
          ['wave-field', 'field-sequence']
        ]) {
          await key(canvas, 'Enter')
          await shot(id, state('.qvc-interference', 'stage', stage), 1500)
        }
        for (let attempt = 0; attempt < 20; attempt += 1) {
          if (await run(state('.qvc-interference', 'outcome', 'true'))) break
          await key(canvas, 'Enter')
          await sleep(800)
        }
        await shot('wave-outcome', state('.qvc-interference', 'outcome', 'true'), 1000)
        await key(canvas, 'Enter')
        await popup()
      },
      'states-of-matter': async () => {
        await wait(state('.som', 'media-state', 'ready'))
        for (const [id, frame] of [['solid', 0], ['liquid', 150], ['gas', 250], ['topoconductor', 399]]) {
          await run(`(() => {const range = document.querySelector('.som__range'); range.value = ${frame};
            range.dispatchEvent(new Event('input', {bubbles:true}));
            range.dispatchEvent(new Event('change', {bubbles:true}));})()`)
          await shot(id, state('.som', 'phase', id), 1200)
        }
        await popup()
      },
      'qubit-explorer': async () => {
        await shot('intro', state('.qe', 'intro', 'visible'), 2500)
        await click('[data-qe-continue]')
        await shot('superconductor', state('.qe', 'material-step', 'superconductor'), 1300)
        await click('[data-qe-continue]')
        await shot('semiconductor', state('.qe', 'material-step', 'semiconductor'), 1300)
        await click('[data-qe-continue]')
        await shot('combine', state('.qe', 'phase', 'ready'), 1200)
        await click('[data-qe-continue]')
        await shot('result', state('.qe', 'end-screen', 'result'), 100)
        await shot('named', state('.qe', 'end-screen', 'named'), 700)
        await shot('conditions', state('.qe', 'end-screen', 'conditions'), 500)
        await popup()
      },
      'protecting-information': async () => {
        await shot('intro', exists('.pqi.is-revealed'), 1500)
        for (const [id, turns] of [['temperature', 37], ['voltage', 23]]) {
          await key(`[data-pqi-dial="${id}"]`, 'ArrowRight', turns)
          await shot(id, state('.pqi', 'focus', id), 1500)
        }
        await key('[data-pqi-dial="magnetic"]', 'ArrowRight')
        await shot('magnetic', state('.pqi', 'focus', 'magnetic'))
        await key('[data-pqi-dial="magnetic"]', 'ArrowRight', 19)
        await shot('activated', state('.pqi', 'complete', 'true'), 1800)
        await popup()
      },
      'build-nanowire': async () => {
        await shot('atom', state('.nw', 'phase', 'awaitingStart'), 1000)
        await click('[data-nw-action="start"]')
        await shot('ready', state('.nw', 'phase', 'ready'), 1000)
        await key('[data-nw-experience]', 'ArrowDown')
        await shot('inspect', state('.nw', 'phase', 'inspect'), 1200)
        // Sweep with the supported keyboard controls. The app's own magnetic
        // targeting finds the defect; no scene internals or fake state changes.
        await run(`(async () => {
          const root = document.querySelector('.nw'), loupe = root.querySelector('[data-nw-loupe]');
          const key = value => loupe.dispatchEvent(new KeyboardEvent('keydown', {key:value,bubbles:true,cancelable:true}));
          for (let i=0;i<110;i++) {key('ArrowLeft');key('ArrowUp');}
          for (let row=0;row<85 && root.dataset.phase==='inspect';row++) {
            for(let col=0;col<65 && root.dataset.phase==='inspect';col++) key(row%2 ? 'ArrowLeft':'ArrowRight');
            key('ArrowDown'); key('ArrowDown');
            await new Promise(resolve => requestAnimationFrame(resolve));
          }
        })()`)
        await shot('targeted', state('.nw', 'phase', 'targeted'), 100)
        await shot('repaired', state('.nw', 'phase', 'repaired'), 100)
        await shot('finale', state('.nw', 'complete', 'true'), 800)
        await popup()
      },
      'build-majorana-2': async () => {
        await shot('intro', exists('[data-majorana-action="start"]:not(:disabled)'), 1200)
        await click('[data-majorana-action="start"]')
        await shot('components', state('[data-majorana-root]', 'components-phase', 'focus'), 1200)
        await click('[data-majorana-action="next-pathways"]')
        await shot('pathways', state('[data-majorana-root]', 'current-view', 'pathways'), 7000)
        if (await run(exists('[data-pathways-guidance].is-visible'))) {
          await click('[data-pathways-guidance].is-visible')
        }
        await click('[data-majorana-action="next-build"]')
        await shot('build', state('[data-majorana-root]', 'current-view', 'build'), 3500)
        await click('[data-build-part="qpu-stack"]')
        await shot('qpu', exists('[data-build-slot="qpu-stack"].is-filled'), 1000)
        await click('[data-build-part="cryo-cmos"]')
        await shot('complete', exists('[data-build-slot="cryo-cmos"].is-filled'), 1300)
        await click('[data-majorana-action="finish"]')
        await popup()
      },
      'measurement-based': async () => {
        for (const [index, id] of ['opening', 'measurement-pair', 'measurement-sequence', 'protected-information', 'built-for-scale'].entries()) {
          if (index > 0) await key('.mbqc', 'Enter')
          await shot(id, exists(`.mbqc[data-step="${id}"][data-phase="stable"]`), 1000)
        }
        await key('.mbqc', 'Enter')
        await popup()
      },
      nanoscale: async () => {
        for (const [index, id] of ['splash', 'cryostat', 'majorana', 'chip', 'array', 'nanowire', 'scale'].entries()) {
          if (index > 0) await key('.nz', 'ArrowUp')
          await shot(id, state('.nz', 'stop', index), index === 6 ? 2500 : 1400)
        }
        await popup()
      }
    }

    for (const group of manifest.groups) {
      activeGroup = group
      activeScreen = 'opening'
      console.log(group.title)
      if (group.id !== 'shell') {
        await run('__kioskApp.openMenu(); true')
        await wait('__kioskApp.moduleHost.currentModule === null')
        await run(`(() => { const id = ${JSON.stringify(group.id)};
          const index = __kioskApp.moduleCarousel.cards.findIndex(card => card.dataset.moduleId === id);
          __kioskApp.moduleCarousel.setIndex(index, {animate:false}); })()`)
        await shot('menu', exists(`.module-card[data-module-id="${group.id}"][data-carousel-position="active"]`), 2200)
        await run(`__kioskApp.openModule(${JSON.stringify(group.id)}); true`)
        await wait(`__kioskApp.activeModuleId === ${JSON.stringify(group.id)} && !__kioskApp.isOpeningExperience &&
          document.querySelector('#module-host [data-module-stage][aria-busy="false"]') !== null`)
      }
      await flows[group.id]()
      const missing = group.screens.filter(screen => !screen.file)
      if (missing.length) throw new Error(`Missing captures: ${missing.map(screen => screen.id).join(', ')}`)
    }
    manifest.status = 'complete'
    console.log(`Captured ${manifest.groups.flatMap(group => group.screens).length} screens.`)
  } catch (error) {
    manifest.status = 'failed'
    manifest.errors.push(`${activeGroup?.id || 'startup'}/${activeScreen || 'startup'}: ${error.stack || error}`)
    console.error(manifest.errors.at(-1))
    if (win && !win.isDestroyed()) {
      try {
        fs.writeFileSync(path.join(output, 'failure.png'), (await win.webContents.capturePage()).toPNG())
      } catch (captureError) {
        manifest.errors.push(`Could not capture failure: ${captureError.message}`)
      }
    }
    process.exitCode = 1
  } finally {
    clearTimeout(deadline)
    manifest.finishedAt = new Date().toISOString()
    save()
    win?.destroy()
    await server?.close()
    if (!process.env.IQM_SCREENSHOT_PROFILE) {
      console.warn(`Direct Electron launch: temporary profile remains at ${profile}. Use the npm command for automatic cleanup.`)
    }
    console.log(`Contact sheet: ${path.join(output, 'index.html')}`)
    app.exit(process.exitCode || 0)
  }
}

function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
    return
  }
  if (options.help) {
    console.log('Usage: npm run capture:screenshots -- [--only <id,id,...>] [--list] [--help]')
    console.log('Writes 1080 x 1920 PNGs, manifest.json and index.html to screenshots/<timestamp>.')
    return
  }
  if (options.list) {
    for (const group of options.groups) {
      console.log(`${group.id} (${group.screens.length})`)
      for (const [id, title] of group.screens) console.log(`  ${id}: ${title}`)
    }
    return
  }
  if (!process.versions.electron) {
    const { spawnSync } = require('node:child_process')
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iqm-screenshots-'))
    try {
      const result = spawnSync(require('electron'), [__filename, ...process.argv.slice(2)], {
        cwd: ROOT, env: { ...env, IQM_SCREENSHOT_PROFILE: profile }, stdio: 'inherit'
      })
      if (result.error) console.error(result.error)
      process.exitCode = result.status ?? 1
    } finally {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
    return
  }
  captureKiosk(options.groups).catch(error => {
    console.error(error)
    require('electron').app.exit(1)
  })
}

module.exports = { parseArgs, renderReport }
if (require.main === module || process.versions.electron) main()
