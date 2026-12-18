import Phaser from 'phaser'
import map from '../assets/level1.json'
import tiles from '../assets/level1.png'

export const tileSize = map.tilewidth
export const viewWidth = 768
export const viewHeight = 416
const offsetX = 16
const offsetY = 25

export function preloadArt(scene: Phaser.Scene) {
  scene.load.tilemapTiledJSON('grove-map', map)
  scene.load.spritesheet('grove', tiles, { frameWidth: tileSize, frameHeight: tileSize })
}

export function paintWorld(scene: Phaser.Scene) {
  const tilemap = scene.make.tilemap({ key: 'grove-map' })
  const tileset = tilemap.addTilesetImage('forest', 'grove')!
  for (const layer of ['ground', 'shade', 'paths', 'water', 'bridges', 'plants', 'walls']) {
    tilemap.createLayer(layer, tileset)
  }
}

export function paintGround(scene: Phaser.Scene) {
  const ground = map.layers[0].data!
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 24; x++) {
      const tile = ground[(y + offsetY) * map.width + x + offsetX]
      scene.add.image(x * tileSize, y * tileSize, 'grove', (tile & 0x1fffffff) - 1).setOrigin(0)
    }
  }
}
