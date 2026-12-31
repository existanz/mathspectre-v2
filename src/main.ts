import Phaser from 'phaser'
import './style.css'
import { scenes } from './scenes'
import { GameUI } from './ui'
import { bindFullscreen } from './fullscreen'
import { viewHeight, viewWidth } from './scenes/art'
import { levelProgress, SaveStore } from './game/save'
import { worlds } from './game/world'

const store = new SaveStore()
const { biome, motion } = store.state
const progress = levelProgress(store.state)
const map = worlds[biome].map
const tavern = map.location('tavern')
const position = progress.checkpoint ? { x: tavern.x, y: tavern.y + 1 } : map.location('spawn')

new Phaser.Game({
  type: Phaser.CANVAS,
  width: viewWidth,
  height: viewHeight,
  parent: 'canvas',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: scenes({ biome, position, defeated: progress.defeated, motion }),
  callbacks: { postBoot: game => {
    new GameUI(game, store)
    bindFullscreen(game)
    game.scene.getScene('World').events.once(Phaser.Scenes.Events.CREATE, () => game.scene.start('MusicLoader'))
  } },
})
