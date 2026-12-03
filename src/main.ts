import Phaser from 'phaser'
import './style.css'
import { scenes } from './scenes'
import { GameUI } from './ui'
import { bindFullscreen } from './fullscreen'
import { viewHeight, viewWidth } from './scenes/art'

new Phaser.Game({
  type: Phaser.CANVAS,
  width: viewWidth,
  height: viewHeight,
  parent: 'canvas',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: scenes,
  callbacks: { postBoot: game => {
    new GameUI(game)
    bindFullscreen(game.scale)
  } },
})
