import { assetUrl } from './asset-url.js'

let position = 'raised'
const subscribers = new Set()

function setPosition(next, animate) {
  position = next
  for (const update of subscribers) update(position, animate)
}

export function resetModuleControlHeight() {
  setPosition('raised', false)
}

export function mountModuleControlHeight({ root, onActivity, onMotion }) {
  const header = root.querySelector('.microsoft-header, .majorana-module__header')
  if (!header) throw new TypeError('Module height controls require a utility header.')
  header.dataset.heightHeader = ''

  const button = root.ownerDocument.createElement('button')
  button.type = 'button'
  button.className = 'microsoft-header__action module-control-height'
  button.dataset.kioskChrome = ''
  button.innerHTML = `
    <span data-height-label></span>
    <span class="module-control-height__arrow" aria-hidden="true">
      <img src="${assetUrl('assets/ui/chevron-right.svg')}" alt="">
    </span>
  `
  const label = button.querySelector('[data-height-label]')
  root.append(button)
  let animationTimer = null

  function update(next, animate) {
    clearTimeout(animationTimer)
    animationTimer = null
    const changed = root.dataset.controlPosition !== next
    const reducedMotion = root.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches
    root.dataset.controlPosition = next
    label.textContent = next === 'raised' ? 'Lower controls' : 'Raise controls'
    button.setAttribute('aria-pressed', String(next === 'lowered'))
    delete root.dataset.controlMotion
    button.disabled = false
    if (!changed || !animate || reducedMotion) return

    root.dataset.controlMotion = next
    button.disabled = true
    animationTimer = setTimeout(() => {
      delete root.dataset.controlMotion
      button.disabled = false
      animationTimer = null
    }, 300)
    onMotion?.(next)
  }

  const stopPropagation = event => event.stopPropagation()
  const onClick = event => {
    event.stopPropagation()
    onActivity?.()
    setPosition(position === 'raised' ? 'lowered' : 'raised', true)
  }
  button.addEventListener('click', onClick)
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup']) {
    button.addEventListener(type, stopPropagation)
  }
  update(position, false)
  subscribers.add(update)

  return () => {
    clearTimeout(animationTimer)
    subscribers.delete(update)
    button.removeEventListener('click', onClick)
    for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup']) {
      button.removeEventListener(type, stopPropagation)
    }
    button.remove()
    delete header.dataset.heightHeader
    delete root.dataset.controlPosition
    delete root.dataset.controlMotion
  }
}
