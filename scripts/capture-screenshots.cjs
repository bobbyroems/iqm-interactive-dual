const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { parseArgs } = require('node:util')
const { walkthroughs } = require('./screenshot-moments.cjs')

const root = path.resolve(__dirname, '..')
const moduleIds = Object.keys(walkthroughs)

function options(args) {
  const { values } = parseArgs({
    args,
    options: {
      only: { type: 'string' },
      position: { type: 'string', default: 'both' },
      out: { type: 'string', default: 'screenshots' },
      help: { type: 'boolean', default: false }
    }
  })
  const selected = values.only === undefined ? moduleIds : values.only.split(',')
  if (!selected.length || selected.some(id => !moduleIds.includes(id))) {
    throw new Error(`--only must contain comma-separated module IDs: ${moduleIds.join(', ')}`)
  }
  if (!['both', 'raised', 'lowered'].includes(values.position)) {
    throw new Error('--position must be both, raised, or lowered')
  }
  if (!values.out.trim()) throw new Error('--out must be a nonempty directory')
  return {
    ...values,
    selected: [...new Set(selected)],
    positions: values.position === 'both' ? ['raised', 'lowered'] : [values.position]
  }
}

async function capture(config, profile) {
  const { app, BrowserWindow, nativeImage, session } = require('electron')
  if (!profile) throw new Error('Launch with npm run capture:screenshots, not Electron directly')
  app.setPath('userData', profile)
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
  app.on('will-quit', event => event.preventDefault())
  let server
  let window
  let current = 'startup'
  let output
  let failed = false
  let count = 0
  const deadline = setTimeout(() => {
    console.error(`Capture exceeded 45 minutes at ${current}. Partial PNGs: ${output}`)
    app.exit(1)
  }, 45 * 60 * 1000)

  try {
    await app.whenReady()
    // Screenshots are local review work, not visitor analytics.
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const url = new URL(details.url)
      callback({ cancel: !['127.0.0.1', 'localhost'].includes(url.hostname) &&
        !['data:', 'blob:', 'devtools:', 'about:'].includes(url.protocol) })
    })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    output = path.join(path.resolve(config.out), stamp)
    fs.mkdirSync(output, { recursive: true })
    console.log(`Saving 1080 x 1920 PNGs to ${output}`)

    const { createServer } = await import('vite')
    server = await createServer({
      configFile: path.join(root, 'vite.config.js'),
      cacheDir: path.join(profile, 'vite-cache'),
      server: { host: '127.0.0.1', port: 0, open: false }
    })
    await server.listen()
    const url = `http://127.0.0.1:${server.httpServer.address().port}`
    window = new BrowserWindow({
      width: 1080, height: 1920, useContentSize: true, show: false,
      webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: true }
    })
    const page = window.webContents
    page.setZoomFactor(1)
    await window.loadURL('about:blank')
    page.debugger.attach('1.3')
    await page.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false,
      screenWidth: 1080, screenHeight: 1920
    })
    page.on('render-process-gone', (_event, details) => {
      console.error(`Capture renderer exited at ${current}: ${details.reason}`)
      app.exit(1)
    })
    const bounded = async (promise, label) => {
      let timer
      try {
        return await Promise.race([promise, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`${label} timed out`)), 90000)
        })])
      } finally {
        clearTimeout(timer)
      }
    }
    const run = source => bounded(page.executeJavaScript(source, true), `Renderer operation at ${current}`)
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    const wait = async (predicate, timeout = 90000) => {
      const until = Date.now() + timeout
      while (!await run(`Boolean(${predicate})`)) {
        const error = await run(`document.querySelector('[data-module-state="error"]')?.textContent`)
        if (error) throw new Error(error.trim())
        if (Date.now() >= until) throw new Error(`Timed out waiting for ${predicate}`)
        await sleep(100)
      }
    }
    const click = async selector => {
      await wait(`(() => {
        const e = document.querySelector(${JSON.stringify(selector)});
        return e && !e.disabled && !e.closest('[hidden], [inert]') && e.getBoundingClientRect().width > 0;
      })()`)
      await run(`document.querySelector(${JSON.stringify(selector)}).click()`)
    }
    const key = (selector, value) => run(`(() => {
      const e = document.querySelector(${JSON.stringify(selector)});
      if (!e) throw new Error('Missing keyboard target: ' + ${JSON.stringify(selector)});
      e.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(value)}, bubbles: true }));
    })()`)
    const swipe = async selector => {
      const bounds = await run(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`)
      const x = Math.round(bounds.x + bounds.width / 2)
      const y = Math.round(bounds.y + bounds.height * 0.65)
      page.sendInputEvent({ type: 'mouseMove', x, y })
      page.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, x, y })
      for (let step = 1; step <= 12; step++) {
        page.sendInputEvent({ type: 'mouseMove', x, y: y - step * 20, movementY: -20 })
        await sleep(16)
      }
      page.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, x, y: y - 240 })
    }
    const save = async relative => {
      console.log(`Capturing ${relative}`)
      await run('document.fonts.ready')
      const { data } = await bounded(page.debugger.sendCommand('Page.captureScreenshot', {
        format: 'png', captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 }
      }), 'Screenshot')
      const image = nativeImage.createFromBuffer(Buffer.from(data, 'base64'))
      const size = image.getSize()
      if (size.width !== 1080 || size.height !== 1920) {
        throw new Error(`Unexpected screenshot size ${size.width} x ${size.height}`)
      }
      const filename = path.join(output, relative)
      fs.mkdirSync(path.dirname(filename), { recursive: true })
      fs.writeFileSync(filename, image.toPNG(), { flag: 'wx' })
      count++
      console.log(`  ${relative}`)
    }
    const load = async () => {
      console.log('Loading capture instance')
      if (page.getURL().startsWith(url)) {
        await run("sessionStorage.removeItem('kiosk-dev-view')")
      }
      await window.loadURL(url)
      await wait('window.__kioskApp?.settings')
      await run(`(() => {
        const app = window.__kioskApp;
        app.idleController.stop();
      })()`)
      await sleep(1200)
    }

    for (const id of config.selected) {
      current = id
      await load()
      if (id === config.selected[0]) {
        await save(path.join('00-home', '01-attract.png'))
      }
      await run(`(() => {
        const app = window.__kioskApp;
        app.openMenu();
        app.moduleCarousel.setIndex(${moduleIds.indexOf(id)}, { animate: false });
        app.idleController.stop();
      })()`)
      await sleep(1800)
      await save(path.join(id, '00-menu.png'))

      for (const position of config.positions) {
        current = `${id}/${position}`
        console.log(`Walking ${current}`)
        // A fresh renderer releases the previous walkthrough's video/GPU resources.
        await load()
        const status = await run(`(async () => {
          const { getModule } = await import('/js/modules/module-registry.js');
          const result = await window.__kioskApp.activateModule(getModule(${JSON.stringify(id)}));
          window.__kioskApp.idleController.stop();
          return { status: result.status, error: result.error?.message };
        })()`)
        if (status.status !== 'active') throw new Error(`${id}: ${status.error || status.status}`)
        await wait('document.querySelector("[data-control-position]")')
        if (position === 'lowered') await click('.module-control-height')
        await sleep(900)
        let index = 0
        const shot = async (name, settleMs = 700) => {
          current = `${id}/${position}/${name}`
          await wait('!document.querySelector(".qvc.is-transitioning")')
          await wait(`document.querySelector('[data-control-position="${position}"]:not([data-control-motion])')`)
          await sleep(settleMs)
          await save(path.join(id, `${String(++index).padStart(2, '0')}-${name}--${position}.png`))
        }
        const popup = async () => {
          await wait('document.querySelector(".kiosk-up-next-popup[data-showing=\\"true\\"]")')
          await shot('up-next', 600)
        }
        await walkthroughs[id]({ run, wait, click, key, swipe, sleep, shot, popup })
      }
    }
    console.log(`Captured ${count} PNGs.\n${output}`)
  } catch (error) {
    failed = true
    console.error(`Capture failed at ${current}:`, error)
    console.error(`Partial collection retained at ${output || '(not created)'}. No success was reported.`)
  } finally {
    clearTimeout(deadline)
    window?.destroy()
    try {
      await server?.close()
    } finally {
      app.exit(failed ? 1 : 0)
    }
  }
}

if (require.main === module || process.versions.electron) {
  try {
    const args = process.argv.slice(2)
    const config = options(args)
    if (config.help) {
      console.log(`Usage: npm run capture:screenshots -- [--only id,id] [--position both|raised|lowered] [--out directory]\nModules: ${moduleIds.join(', ')}`)
    } else if (!process.versions.electron) {
      const { spawnSync } = require('node:child_process')
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'iqm-screenshots-'))
      env.IQM_SCREENSHOT_PROFILE = profile
      try {
        const result = spawnSync(require('electron'), [__filename, ...args], { stdio: 'inherit', env, cwd: root })
        if (result.error) throw result.error
        process.exitCode = result.status ?? 1
      } finally {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
      }
    } else {
      capture(config, process.env.IQM_SCREENSHOT_PROFILE).catch(error => {
        console.error(error)
        require('electron').app.exit(1)
      })
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = { options }
