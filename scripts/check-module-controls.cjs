const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { app, BrowserWindow } = require('electron')

const root = path.resolve(__dirname, '..')
const outputFlag = process.argv.indexOf('--out')
const output = outputFlag < 0
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'iqm-module-controls-'))
  : path.resolve(process.argv[outputFlag + 1])
fs.mkdirSync(output, { recursive: true })
app.setPath('userData', path.join(output, 'electron-profile'))
let server
let window

function log(message) {
  console.log(message)
  fs.appendFileSync(path.join(output, 'results.log'), message + '\n')
}

async function main() {
  await app.whenReady()
  fs.writeFileSync(path.join(output, 'results.log'), '')
  log('Preparing production module fixture')
  const { createServer } = await import('vite')
  const styles = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8')
    .match(/<link rel="stylesheet"[^>]+>/g).join('\n')
  server = await createServer({
    configFile: path.join(root, 'vite.config.js'),
    cacheDir: path.join(output, 'vite-cache'),
    plugins: [{
      name: 'module-controls-layout-fixture',
      configureServer(vite) {
        vite.middlewares.use('/__module-controls', (_request, response) => {
          response.setHeader('Content-Type', 'text/html')
          response.end(`<!doctype html><html><head>${styles}</head><body>
            <div id="kiosk-stage" style="--stage-scale:0.25">
              <section class="screen screen--module is-active">
                <div id="module-host" class="module-host"></div>
              </section>
            </div></body></html>`)
        })
      }
    }],
    server: { host: '127.0.0.1', port: 0, strictPort: false }
  })
  await server.listen()
  window = new BrowserWindow({
    width: 540, height: 960, useContentSize: true, show: false,
    webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: true }
  })
  const page = window.webContents
  await window.loadURL('about:blank')
  page.debugger.attach('1.3')
  await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  })
  await window.loadURL(`http://127.0.0.1:${server.httpServer.address().port}/__module-controls`)
  const run = source => page.executeJavaScript(source, true)
  const modules = await run(`(async () => {
    const { MODULES } = await import('/js/modules/module-registry.js');
    const { ModuleHost } = await import('/js/core/module-host.js');
    const { resetModuleControlHeight } = await import('/js/core/module-control-height.js');
    window.resetHeight = resetModuleControlHeight;
    window.modules = MODULES;
    window.activity = 0;
    window.exits = 0;
    window.host = new ModuleHost({
      root: document.getElementById('module-host'), mountTimeoutMs: 90000,
      onActivity: () => window.activity++,
      navigate: { menu: () => window.exits++, home: () => window.exits++ }
    });
    window.frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.waitFor = async predicate => {
      const deadline = Date.now() + 45000;
      while (!predicate()) {
        if (Date.now() > deadline) throw new Error('Module interaction did not settle');
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    };
    window.inspectControls = () => {
      const root = document.querySelector('[data-control-position]');
      const header = root.querySelector('[data-height-header]');
      const band = root.querySelector('.kiosk-module-band');
      const toggle = root.querySelector('.module-control-height');
      const origin = document.getElementById('kiosk-stage').getBoundingClientRect();
      const box = element => {
        const r = element.getBoundingClientRect();
        return { top: (r.top - origin.top) * 4, bottom: (r.bottom - origin.top) * 4, left: (r.left - origin.left) * 4, right: (r.right - origin.left) * 4 };
      };
      const rect = toggle.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      const visible = element => {
        for (let node = element; node && node !== root; node = node.parentElement) {
          const css = getComputedStyle(node);
          if (node.hidden || css.visibility === 'hidden' || Number(css.opacity) < 0.01 || css.display === 'none') return false;
        }
        return element.getBoundingClientRect().width > 1;
      };
      return {
        position: root.dataset.controlPosition,
        contentOffset: getComputedStyle(root).getPropertyValue('--control-content-y'),
        experienceTranslate: root.querySelector('.qvc__experience') && getComputedStyle(root.querySelector('.qvc__experience')).translate,
        label: toggle.textContent.trim(),
        header: box(header), band: box(band), toggle: box(toggle),
        toggleReachable: hit === toggle || toggle.contains(hit),
        text: [...root.querySelectorAll('h2, p')].filter(e => visible(e) && !e.closest('[data-kiosk-chrome], [data-height-header]')).map(e => ({
          text: e.textContent.trim().slice(0, 100), ...box(e),
          clipped: getComputedStyle(e).overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2)
        }))
      };
    };
    return MODULES.map(m => m.id);
  })()`)

  const onlyFlag = process.argv.indexOf('--only')
  const selected = process.argv.includes('--screens-only') ? []
    : onlyFlag < 0 ? modules : modules.filter(id => process.argv[onlyFlag + 1].split(',').includes(id))
  const surfaceSelectors = {
    'protecting-information': '.pqi__experience',
    'build-majorana-2': '.majorana-module__views',
    nanoscale: '.nz__stack'
  }
  const surfaceBox = selector => run(`(() => {
    const surface = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    const stage = document.getElementById('kiosk-stage').getBoundingClientRect();
    return {
      top: (surface.top - stage.top) * 4,
      bottom: (surface.bottom - stage.top) * 4,
      left: (surface.left - stage.left) * 4,
      right: (surface.right - stage.left) * 4
    };
  })()`)
  for (const id of selected) {
    log(`Mounting ${id}`)
    const status = await run(`host.mount(modules.find(m => m.id === ${JSON.stringify(id)})).then(r => ({ status: r.status, error: r.error?.message }))`)
    assert.equal(status.status, 'active', `${id}: ${status.error}`)
    await run('document.fonts.ready.then(() => new Promise(resolve => setTimeout(resolve, 500))).then(frame)')
    const initial = await run('inspectControls()')
    assert.equal(initial.position, 'raised', `${id}: session reset`)
    assert.ok(initial.toggleReachable, `${id}: lower button hit target`)
    assert.equal(initial.header.top, 0, `${id}: raised header`)
    const surfaceSelector = surfaceSelectors[id]
    const raisedSurface = surfaceSelector ? await surfaceBox(surfaceSelector) : null
    if (id === 'states-of-matter') {
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }]
      })
      const frostMotion = await run(`(async () => {
        const canvas = document.querySelector('.som__state-shader');
        const gl = canvas.getContext('webgl2');
        if (!gl) throw new Error('Frost coverage check requires the production WebGL canvas');
        let drawn = false;
        const originalDraws = new Map();
        for (const name of ['drawArrays', 'drawElements']) {
          originalDraws.set(name, gl[name]);
          gl[name] = function (...args) {
            originalDraws.get(name).apply(this, args);
            drawn = true;
          };
        }
        for (const name of ['width', 'height']) {
          const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, name);
          Object.defineProperty(canvas, name, {
            configurable: true,
            get() { return descriptor.get.call(this); },
            set(value) {
              descriptor.set.call(this, value);
              drawn = false;
            }
          });
        }
        const samples = [];
        let lastHeight = canvas.clientHeight;
        const observer = new ResizeObserver(() => {
          if (canvas.clientHeight === lastHeight) return;
          lastHeight = canvas.clientHeight;
          samples.push({ height: lastHeight, drawn });
        });
        observer.observe(canvas);
        try {
          await waitFor(() => drawn);
          for (let toggle = 0; toggle < 2; toggle++) {
            document.querySelector('.module-control-height').click();
            await new Promise(resolve => setTimeout(resolve, 450));
            await frame();
          }
        } finally {
          observer.disconnect();
          for (const [name, original] of originalDraws) gl[name] = original;
          delete canvas.width;
          delete canvas.height;
        }
        return samples;
      })()`)
      assert.ok(frostMotion.length >= 4, 'States of Matter: samples both animated media resizes')
      assert.ok(frostMotion.every(sample => sample.drawn),
        `States of Matter: frost remains drawn after every animated resize: ${JSON.stringify(frostMotion)}`)
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
      })
      for (const selector of ['.som__media', '.som__state-shader']) {
        const surface = await surfaceBox(selector)
        assert.equal(surface.top, -600, `States of Matter: raised ${selector} retains its top offset`)
        assert.equal(surface.bottom, 3840, `States of Matter: raised ${selector} reaches the bottom edge`)
      }
    }
    await run(`(() => {
      const root = document.querySelector('[data-control-position]');
      window.previousRoot = root;
      window.previousMedia = [...root.querySelectorAll('video, canvas, input')];
      window.previousRanges = [...root.querySelectorAll('input')].map(e => e.value);
      window.previousState = JSON.stringify(Object.entries(root.dataset).filter(([key]) => !key.startsWith('control')));
      root.querySelector('.module-control-height').focus();
    })()`)
    page.sendInputEvent({ type: 'keyDown', keyCode: 'Space' })
    page.sendInputEvent({ type: 'keyUp', keyCode: 'Space' })
    await run('new Promise(resolve => setTimeout(resolve, 400)).then(frame)')
    const lowered = await run(`(() => {
      const result = inspectControls();
      const root = document.querySelector('[data-control-position]');
      result.sameRoot = previousRoot === root;
      result.sameMedia = previousMedia.every(e => root.contains(e));
      result.sameRanges = JSON.stringify(previousRanges) === JSON.stringify([...root.querySelectorAll('input')].map(e => e.value));
      result.sameState = previousState === JSON.stringify(Object.entries(root.dataset).filter(([key]) => !key.startsWith('control')));
      result.focusRetained = document.activeElement === root.querySelector('.module-control-height');
      return result;
    })()`)
    assert.equal(lowered.position, 'lowered', `${id}: keyboard lowering`)
    assert.equal(lowered.header.top, 3720, `${id}: lowered header`)
    assert.equal(lowered.header.bottom, 3840, `${id}: header inside stage`)
    assert.ok(Math.abs(lowered.band.bottom - 3720) < 1, `${id}: title band above header`)
    assert.equal(lowered.toggle.top, 48, `${id}: raise button at top`)
    assert.ok(lowered.toggleReachable && lowered.sameRoot && lowered.sameMedia && lowered.sameRanges && lowered.sameState && lowered.focusRetained, `${id}: retained interaction/media state: ${JSON.stringify(lowered)}`)
    if (id === 'states-of-matter') {
      for (const selector of ['.som__media', '.som__state-shader']) {
        const surface = await surfaceBox(selector)
        assert.equal(surface.top, -280, `States of Matter: lowered ${selector} retains its top offset`)
        assert.equal(surface.bottom, 3560, `States of Matter: lowered ${selector} retains its bottom edge`)
      }
    }
    if (surfaceSelector) {
      const surface = await surfaceBox(surfaceSelector)
      assert.ok(surface.top <= 0 && surface.bottom >= lowered.band.top && surface.left <= 0 && surface.right >= 2160,
        `${id}: lowered surface must cover the stage above the utility bars: ${JSON.stringify(surface)}`)
      if (id === 'nanoscale') {
        assert.deepEqual(await surfaceBox('.nz__dimension'), surface, 'Nanoscale: scale annotations stay registered with the scene')
        const splashArt = await surfaceBox('[data-nz-scene="splash-room"] [data-nz-art-layer="primary"]')
        assert.ok(Math.abs(splashArt.top) < 1, `Nanoscale: splash artwork must reach the top edge, not just its container: ${JSON.stringify(splashArt)}`)
      }
    }
    const textFailures = lowered.text.filter(t => t.top < 0 || t.bottom > lowered.band.top || t.clipped)
    fs.appendFileSync(path.join(output, 'results.log'), JSON.stringify({ id, raised: initial, lowered, textFailures }) + '\n')
    log(`${id}: utility controls and retained state verified`)
    const image = await page.capturePage()
    fs.writeFileSync(path.join(output, `${id}-lowered.png`), image.toPNG())
    assert.deepEqual(textFailures, [], `${id}: visible text must fit above the utility bars`)

    const point = await run(`(() => {
      const r = document.querySelector('.module-control-height').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`)
    await page.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ ...point, id: 1 }]
    })
    await page.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await run('new Promise(resolve => setTimeout(resolve, 500)).then(frame)')
    assert.equal((await run('inspectControls()')).position, 'raised', `${id}: touch raising`)
    if (id === 'states-of-matter') {
      assert.equal((await surfaceBox('.som__state-shader')).bottom, 3840, 'States of Matter: raising restores frost coverage to the bottom edge')
    }
    if (surfaceSelector) {
      assert.deepEqual(await surfaceBox(surfaceSelector), raisedSurface, `${id}: raising restores the original surface geometry`)
    }
    await run(`document.querySelector('.module-control-height').click()`)
    await run('new Promise(resolve => setTimeout(resolve, 400)).then(frame)')

    if (id === 'quantum-vs-classical') {
      await run(`(async () => {
        document.querySelector('[data-qvc-game="superposition"]').click();
        await waitFor(() => document.querySelector('[data-qvc-root]').dataset.view !== 'menu' && !document.querySelector('[data-qvc-root]').classList.contains('is-transitioning'));
      })()`)
      const backReachable = await run(`(() => {
        const back = document.querySelector('[data-qvc-action="back"]');
        const r = back.getBoundingClientRect();
        return back.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })()`)
      assert.ok(backReachable, 'QVC: lowered Back must be reachable inside a game')
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }]
      })
      for (const position of ['lowered', 'raised']) {
        if (position === 'raised') {
          await run(`document.querySelector('.module-control-height').click(); new Promise(resolve => setTimeout(resolve, 400)).then(frame)`)
        }
        const motion = await run(`(() => {
          const root = document.querySelector('[data-qvc-root]');
          const band = root.querySelector('.kiosk-module-band');
          const nav = band.querySelector('.kiosk-submodule-nav');
          if (!nav) throw new Error('QVC game must expose its numbered band navigation');
          const snapshot = () => ({
            band: band.getBoundingClientRect().top * 4,
            nav: nav.getBoundingClientRect().top * 4,
            header: root.querySelector('[data-height-header]').getBoundingClientRect().top * 4
          });
          const sample = () => {
            const animation = band.getAnimations().find(a => a.transitionProperty === 'transform');
            if (!animation) throw new Error('QVC band transform transition did not start');
            animation.pause();
            animation.currentTime = 90;
            const halfway = snapshot();
            animation.finish();
            return { halfway, end: snapshot(), duration: animation.effect.getTiming().duration };
          };
          const start = snapshot();
          band.classList.add('qvc-module-band--withdrawn');
          const out = sample();
          band.classList.remove('qvc-module-band--withdrawn');
          const back = sample();
          return {
            start, out, back,
            distance: band.getBoundingClientRect().height * 4 + parseFloat(getComputedStyle(band).getPropertyValue('--band-top'))
          };
        })()`)
        const sign = position === 'lowered' ? 1 : -1
        const displacement = motion.out.end.band - motion.start.band
        assert.ok(Math.abs(displacement - sign * motion.distance) < 1, `QVC ${position}: band exits toward the nearest edge`)
        for (const phase of [motion.out, motion.back]) {
          assert.equal(phase.duration, 180, `QVC ${position}: preserves slide timing`)
          assert.ok(sign * (phase.halfway.band - motion.start.band) > 0 &&
            sign * (phase.halfway.band - motion.out.end.band) < 0, `QVC ${position}: slides through the mirrored midpoint`)
          for (const sample of [phase.halfway, phase.end]) {
            assert.ok(Math.abs((sample.nav - motion.start.nav) - (sample.band - motion.start.band)) < 1, `QVC ${position}: numbered navigation travels with the band`)
            assert.equal(sample.header, motion.start.header, `QVC ${position}: utility header remains fixed`)
          }
        }
        assert.ok(Math.abs(motion.back.end.band - motion.start.band) < 1, `QVC ${position}: band returns to its original position`)
      }
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
      })
      await run(`document.querySelector('.module-control-height').click(); frame()`)
      log('QVC: raised and lowered band/navigation slide directions verified')
      await run(`(async () => {
        document.querySelector('[data-qvc-action="back"]').click();
        await waitFor(() => document.querySelector('[data-qvc-root]').dataset.view === 'menu');
      })()`)
    }

    if (id === 'states-of-matter') {
      await run(`(async () => {
        const slider = document.querySelector('.som__range');
        slider.value = slider.max;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() => document.querySelector('.som').dataset.phase === 'topoconductor');
      })()`)
    }
    if (id === 'build-majorana-2') {
      await run(`(async () => {
        document.querySelector('[data-majorana-action="start"]').click();
        await waitFor(() => document.querySelector('[data-majorana-root]').dataset.currentView === 'components');
      })()`)
    }
    if (id === 'nanoscale') {
      await run(`(async () => {
        const root = document.querySelector('[data-nz-root]');
        root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
        await waitFor(() => root.dataset.stop !== '0');
      })()`)
      const loweredLabel = await surfaceBox('.nz__dimension-label')
      const loweredScene = await surfaceBox('.nz__stack')
      await run(`document.querySelector('.module-control-height').click(); new Promise(resolve => setTimeout(resolve, 400)).then(frame)`)
      const sceneOffset = (await surfaceBox('.nz__stack')).top - loweredScene.top
      assert.deepEqual(await surfaceBox('.nz__dimension-label'), {
        ...loweredLabel,
        top: loweredLabel.top + sceneOffset,
        bottom: loweredLabel.bottom + sceneOffset
      }, 'Nanoscale: measurement label moves with the scene when raising controls')
      await run(`document.querySelector('.module-control-height').click(); new Promise(resolve => setTimeout(resolve, 400)).then(frame)`)
    }
    if (id === 'measurement-based' || id === 'quantum-platform') {
      const selector = id === 'measurement-based' ? '[data-mbqc-next]' : '[data-qp-advance]'
      for (let step = 0; step < (id === 'measurement-based' ? 4 : 5); step++) {
        await run(`(async () => {
          document.querySelector(${JSON.stringify(selector)}).click();
          await waitFor(() => {
            for (const video of document.querySelectorAll('video')) if (!video.paused) video.playbackRate = 16;
            return !document.querySelector('[data-mbqc-root]') || document.querySelector('[data-mbqc-root]').dataset.phase === 'stable';
          });
        })()`)
        const state = await run('inspectControls()')
        assert.deepEqual(state.text.filter(t => t.top < 0 || t.bottom > state.band.top || t.clipped), [], `${id}: reading ${step + 1} fits`)
      }
    }
    const advancedImage = await page.capturePage()
    fs.writeFileSync(path.join(output, `${id}-advanced.png`), advancedImage.toPNG())
    const advanced = await run('inspectControls()')
    assert.deepEqual(advanced.text.filter(t => t.top < 0 || t.bottom > advanced.band.top || t.clipped), [], `${id}: advanced content fits`)
    fs.appendFileSync(path.join(output, 'results.log'), JSON.stringify({ id, advanced }) + '\n')
    await run(`document.querySelector('[data-control-position] [data-height-header] button:last-child').click()`)
    assert.ok(await run('exits > 0'), `${id}: lowered exit still invokes navigation`)
    await run('window.exits = 0; host.unmount()')
    if (id === 'quantum-vs-classical') {
      await run('window.kiosk = { isDevelopment: true }')
    }
    const reentry = await run(`host.mount(modules.find(m => m.id === ${JSON.stringify(id)})).then(r => r.status)`)
    assert.equal(reentry, 'active', `${id}: re-entry`)
    assert.equal(await run(`document.querySelector('[data-control-position]').dataset.controlPosition`), 'lowered', `${id}: choice persists across mounts`)
    if (id === 'quantum-vs-classical') {
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }]
      })
      await run('resetHeight(); new Promise(resolve => setTimeout(resolve, 400)).then(frame)')
      const animation = await run(`(() => {
        const toggle = document.querySelector('.module-control-height');
        toggle.click();
        return {
          disabled: toggle.disabled,
          durations: document.querySelector('[data-height-header]').getAnimations().map(a => a.effect.getTiming().duration)
        };
      })()`)
      assert.equal(animation.disabled, true, 'Animated toggle prevents duplicate activation')
      assert.ok(animation.durations.includes(300), 'Utility bar animation lasts 300 ms')
      await run('new Promise(resolve => setTimeout(resolve, 400)).then(frame)')
      assert.equal((await run('inspectControls()')).header.top, 3720)
      assert.equal(await run(`document.querySelector('.module-control-height').disabled`), false)
      await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
      })
      await run(`(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }));
        await waitFor(() => document.querySelector('.qvc-interference__canvas.is-ready') &&
          !document.querySelector('[data-qvc-root]').classList.contains('is-transitioning'));
      })()`)
      for (const position of ['lowered', 'raised', 'lowered']) {
        const layout = await run(`(async () => {
          const root = document.querySelector('[data-qvc-root]');
          if (root.dataset.controlPosition !== ${JSON.stringify(position)}) {
            root.querySelector('.module-control-height').click();
          }
          await new Promise(resolve => setTimeout(resolve, 400));
          await frame();
          const canvas = root.querySelector('.qvc-interference__canvas');
          const rect = canvas.getBoundingClientRect();
          const stage = document.getElementById('kiosk-stage').getBoundingClientRect();
          const guidance = root.querySelector('.qvc-interference__guidance').getBoundingClientRect();
          return {
            top: (rect.top - stage.top) * 4,
            bottom: (rect.bottom - stage.top) * 4,
            left: (rect.left - stage.left) * 4,
            right: (rect.right - stage.left) * 4,
            guidanceTop: (guidance.top - stage.top) * 4,
            aspectError: Math.abs(canvas.width / canvas.height - rect.width / rect.height),
            reachable: document.elementFromPoint(rect.left + rect.width * 0.9, rect.top + rect.height * 0.6) === canvas
          };
        })()`)
        assert.ok(layout.top <= 0 && layout.bottom >= 3840 && layout.left <= 0 && layout.right >= 2160,
          `Interference ${position}: canvas must cover the stage without an exposed background: ${JSON.stringify(layout)}`)
        assert.equal(layout.guidanceTop, position === 'lowered' ? 720 : 400,
          `Interference ${position}: instructions retain their existing placement`)
        assert.ok(layout.aspectError < 0.01, `Interference ${position}: rendering resizes without stretching`)
        assert.ok(layout.reachable, `Interference ${position}: canvas remains reachable`)
        fs.writeFileSync(path.join(output, `interference-${position}.png`), (await page.capturePage()).toPNG())
      }
      log('Interference: full-bleed canvas, retained instruction positions and input reachability verified')
    }
    await run('resetHeight(); host.unmount()')
  }
  await window.loadURL(`http://127.0.0.1:${server.httpServer.address().port}/`)
  await run(`(async () => {
    const deadline = Date.now() + 45000;
    while (!document.querySelector('.screen--attract > .module-control-height')) {
      if (Date.now() > deadline) throw new Error('Screen controls did not mount');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await document.fonts.ready;
    window.settleControls = () => new Promise(resolve => setTimeout(resolve, 500));
    window.screenLayout = () => {
      const screen = document.querySelector('.screen.is-active');
      const stage = document.getElementById('kiosk-stage').getBoundingClientRect();
      const scale = stage.width / 2160;
      const box = element => {
        const r = element.getBoundingClientRect();
        return { top: (r.top - stage.top) / scale, bottom: (r.bottom - stage.top) / scale };
      };
      const reachable = element => {
        const r = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      };
      const toggle = screen.querySelector('.module-control-height');
      const targets = [...screen.querySelectorAll('#start-button, .module-carousel__arrow:not(:disabled), .module-carousel__indicator')];
      return {
        screen: screen.dataset.screen,
        position: screen.dataset.controlPosition,
        header: box(screen.querySelector('[data-height-header]')),
        toggle: box(toggle), toggleReachable: reachable(toggle),
        label: toggle.textContent.trim(),
        bodyTop: box(screen.querySelector('.attract-body, .menu-body')).top,
        targets: targets.map(element => ({ ...box(element), reachable: reachable(element) })),
        text: [...screen.querySelectorAll('h1, .attract-intro, .module-card.is-active h3, .module-card.is-active .module-card__summary')].map(box)
      };
    };
  })()`)
  for (const screen of ['attract', 'menu']) {
    for (const layout of screen === 'menu' ? ['top', 'center'] : ['top']) {
      await run(`(async () => {
        window.__kioskApp.${screen === 'menu' ? 'openMenu' : 'goHome'}();
        window.__kioskApp.applyMenuLayout(${JSON.stringify(layout)}, { animate: false });
        await settleControls();
      })()`)
      const raised = await run('screenLayout()')
      assert.equal(raised.position, 'raised', `${screen}/${layout}: initial raised position`)
      assert.equal(raised.header.top, 0, `${screen}/${layout}: raised header`)
      assert.ok(raised.toggleReachable, `${screen}/${layout}: lower toggle reachable`)
      await run(`document.querySelector('.screen.is-active .module-control-height').focus()`)
      page.sendInputEvent({ type: 'keyDown', keyCode: 'Space' })
      page.sendInputEvent({ type: 'keyUp', keyCode: 'Space' })
      await run('settleControls()')
      const lowered = await run('screenLayout()')
      assert.equal(lowered.position, 'lowered', `${screen}/${layout}: keyboard lowering`)
      assert.equal(lowered.header.top, 3720, `${screen}/${layout}: lowered header`)
      assert.equal(lowered.toggle.top, 48, `${screen}/${layout}: raise toggle placement`)
      assert.ok(lowered.toggleReachable, `${screen}/${layout}: raise toggle reachable`)
      assert.equal(lowered.bodyTop - raised.bodyTop, layout === 'center' ? 120 : 320,
        `${screen}/${layout}: content moves together`)
      assert.ok(lowered.targets.every(t => t.top >= 0 && t.bottom <= 3720 && t.reachable),
        `${screen}/${layout}: controls fit and are reachable: ${JSON.stringify(lowered.targets)}`)
      assert.ok(lowered.text.every(t => t.top >= 0 && t.bottom <= 3720),
        `${screen}/${layout}: copy fits above header`)
      if (screen === 'attract') {
        assert.equal(await run('window.__kioskApp.idleController.enabled'), true, 'Attract toggle arms idle reset')
        await run(`document.getElementById('start-button').click(); settleControls()`)
        assert.equal((await run('screenLayout()')).position, 'lowered', 'Start preserves height')
      }
      await run('window.__kioskApp.goHome(); settleControls()')
      assert.equal((await run('screenLayout()')).position, 'lowered', 'Manual Home preserves height')
      assert.equal(await run('window.__kioskApp.idleController.enabled'), true, 'Manual Home keeps idle reset armed')
      await run('window.__kioskApp.idleController.onIdle(); settleControls()')
      assert.equal((await run('screenLayout()')).position, 'raised', 'Inactivity resets height')
      assert.equal(await run('window.__kioskApp.idleController.enabled'), false, 'Idle attract stops its timer')
      log(`${screen}/${layout}: keyboard, content bounds, hit targets, navigation and idle reset verified`)
    }
  }
  await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }]
  })
  for (const screen of ['attract', 'menu']) {
    await run(`window.__kioskApp.${screen === 'menu' ? 'openMenu' : 'goHome'}(); settleControls()`)
    const point = await run(`(() => {
      const r = document.querySelector('.screen.is-active .module-control-height').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`)
    await page.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ ...point, id: 1 }]
    })
    await page.debugger.sendCommand('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const animation = await run(`(() => {
      const root = document.querySelector('.screen.is-active');
      return {
        position: root.dataset.controlPosition,
        moving: root.dataset.controlMotion,
        animations: root.getAnimations().map(a => a.transitionProperty)
      };
    })()`)
    assert.equal(animation.position, 'lowered', `${screen}: touch lowering`)
    assert.equal(animation.moving, 'lowered', `${screen}: animated lowering`)
    assert.ok(animation.animations.includes('--control-content-y'), `${screen}: content shift animates`)
    await run('settleControls()')
    assert.equal((await run('screenLayout()')).header.top, 3720, `${screen}: animation settles`)
    await run('window.__kioskApp.onIdle(); settleControls()')
  }
  await page.debugger.sendCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
  })
  const reduced = await run(`(async () => {
    const screen = document.querySelector('.screen.is-active');
    const body = screen.querySelector('.attract-body');
    const before = body.getBoundingClientRect().top;
    screen.querySelector('.module-control-height').click();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const scale = document.getElementById('kiosk-stage').getBoundingClientRect().width / 2160;
    return {
      shift: (body.getBoundingClientRect().top - before) / scale,
      position: screen.dataset.controlPosition,
      motion: screen.dataset.controlMotion,
      transition: getComputedStyle(screen).transition,
      translate: getComputedStyle(body).translate
    };
  })()`)
  assert.equal(reduced.shift, 320, `Reduced motion moves attract content immediately: ${JSON.stringify(reduced)}`)
  await run('window.__kioskApp.onIdle(); settleControls()')
  await run(`(async () => {
    const app = window.__kioskApp;
    const { getModule } = await import('/js/modules/module-registry.js');
    app.openMenu();
    document.querySelector('.screen--menu .module-control-height').click();
    await app.activateModule(getModule('states-of-matter'));
    await settleControls();
  })()`)
  assert.equal(await run(`document.querySelector('#module-host [data-control-position]').dataset.controlPosition`),
    'lowered', 'Module inherits screen height')
  await run(`document.querySelector('#module-host .module-control-height').click(); settleControls()`)
  await run('window.__kioskApp.openMenu(); settleControls()')
  assert.equal((await run('screenLayout()')).position, 'raised', 'Menu reflects height changed inside module')
  await run(`document.querySelector('.screen--menu .module-control-height').click(); settleControls()`)
  await run('window.__kioskApp.onIdle(); settleControls()')
  assert.equal((await run('screenLayout()')).position, 'raised', 'Menu inactivity resets height')
  log(`PASS: attract and both menu layouts, module handoff, plus ${selected.length} module layouts.`)
}

main().catch(error => {
  log(error.stack)
  process.exitCode = 1
}).finally(async () => {
  window?.destroy()
  await server?.close()
  app.exit(process.exitCode || 0)
})
