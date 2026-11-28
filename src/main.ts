import Phaser from 'phaser'
import './style.css'
import { scenes } from './scenes'

const game = new Phaser.Game({
  width: 800,
  height: 600,
  scene: scenes,
})
