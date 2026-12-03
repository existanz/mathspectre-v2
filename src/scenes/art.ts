import Phaser from 'phaser'
import map from '../assets/level1.json'
import tiles from '../assets/level1.png'

export const tileSize = 32
export const viewWidth = 768
export const viewHeight = 416
const offsetX = 16
const offsetY = 25

export function preloadArt(scene: Phaser.Scene) {
  scene.load.tilemapTiledJSON('grove-map', map)
  scene.load.spritesheet('grove', tiles, { frameWidth: 32, frameHeight: 32, spacing: 1 })
}

export function paintWorld(scene: Phaser.Scene) {
  const tilemap = scene.make.tilemap({ key: 'grove-map' })
  const tileset = tilemap.addTilesetImage('base', 'grove')!
  tilemap.createLayer('ground', tileset)
  tilemap.createLayer('walls', tileset)
}

export function paintGround(scene: Phaser.Scene) {
  const ground = map.layers[0].data
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 24; x++) {
      const tile = ground[(y + offsetY) * map.width + x + offsetX]
      scene.add.image(x * tileSize, y * tileSize, 'grove', (tile & 0x1fffffff) - 1).setOrigin(0)
    }
  }
}

export function lodge(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics({ x, y })
  g.fillStyle(0x172017, .6).fillRect(-32, 12, 64, 7)
  g.fillStyle(0x3f3028).fillRect(-28, -12, 56, 29)
  g.fillStyle(0x967451).fillRect(-24, -10, 48, 23)
  g.fillStyle(0x453533).fillRect(-7, -6, 14, 23)
  g.fillStyle(0xf4cd87).fillRect(-20, -3, 9, 8).fillRect(11, -3, 9, 8)
  g.fillStyle(0x53333a).fillRect(-33, -18, 66, 9)
  g.fillStyle(0x795059).fillRect(-28, -25, 56, 8).fillRect(-19, -31, 38, 7)
  g.fillStyle(0xb5796c).fillRect(-19, -31, 38, 3)
  return g
}
