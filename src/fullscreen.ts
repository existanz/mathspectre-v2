import type Phaser from 'phaser'

export function bindFullscreen(scale: Phaser.Scale.ScaleManager) {
  const stage = document.getElementById('stage')!
  const enter = document.getElementById('enter-fullscreen') as HTMLButtonElement
  const exit = document.getElementById('exit-fullscreen') as HTMLButtonElement
  let pending = false

  const expanded = () => document.fullscreenElement === stage || stage.classList.contains('expanded')
  const sync = () => {
    const active = expanded()
    const restoreFocus = document.activeElement === exit
    enter.setAttribute('aria-expanded', String(active))
    exit.hidden = !active
    scale.getParentBounds()
    scale.refresh()
    if (active) exit.focus({ preventScroll: true })
    else if (restoreFocus) enter.focus({ preventScroll: true })
  }

  enter.addEventListener('click', async () => {
    if (pending || expanded()) return
    pending = true
    try {
      if (!stage.requestFullscreen) throw new Error('Fullscreen API is unavailable')
      await stage.requestFullscreen()
    } catch {
      stage.classList.add('expanded')
      sync()
    } finally {
      pending = false
    }
  })

  const collapse = () => {
    if (document.fullscreenElement === stage) {
      void document.exitFullscreen().catch(() => {
        // The browser's fullscreen controls can still close native fullscreen.
      })
    } else {
      stage.classList.remove('expanded')
      sync()
    }
  }

  exit.addEventListener('click', collapse)
  document.addEventListener('fullscreenchange', sync)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && stage.classList.contains('expanded')) {
      event.preventDefault()
      collapse()
    }
  })
}
