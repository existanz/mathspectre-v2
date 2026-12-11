import type Phaser from 'phaser'

export function bindFullscreen(game: Phaser.Game) {
  const stage = document.getElementById('stage')!
  const button = document.getElementById('fullscreen-toggle') as HTMLButtonElement
  let pending = false

  const expanded = () => document.fullscreenElement === stage || stage.classList.contains('expanded')
  const sync = () => {
    const active = expanded()
    button.setAttribute('aria-pressed', String(active))
    button.setAttribute('aria-label', active ? 'Выйти из полноэкранного режима' : 'На весь экран')
    game.scale.getParentBounds()
    game.scale.refresh()
    game.events.emit('fullscreen-state', active)
  }

  const toggle = async () => {
    if (pending) return
    pending = true
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen()
      } else if (stage.classList.contains('expanded')) {
        stage.classList.remove('expanded')
        sync()
      } else {
        try {
          await stage.requestFullscreen()
        } catch {
          stage.classList.add('expanded')
          sync()
        }
      }
    } finally {
      pending = false
    }
  }

  const onToggle = () => { void toggle().catch(console.warn) }
  game.events.on('toggle-fullscreen', onToggle)
  button.addEventListener('click', onToggle)
  button.addEventListener('focus', () => game.events.emit('fullscreen-focus', true))
  button.addEventListener('blur', () => game.events.emit('fullscreen-focus', false))
  document.addEventListener('fullscreenchange', sync)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && stage.classList.contains('expanded')) {
      event.preventDefault()
      onToggle()
    }
  })
}
