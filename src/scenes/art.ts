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
  const key = 'grove-world-art'
  if (!scene.textures.exists(key)) {
    const tilemap = scene.make.tilemap({ key: 'grove-map' })
    const tileset = tilemap.addTilesetImage('forest', 'grove')!
    const texture = scene.textures.createCanvas(key, tilemap.widthInPixels, tilemap.heightInPixels)!
    const context = texture.getContext()
    const source = scene.textures.get('grove').getSourceImage() as HTMLImageElement | HTMLCanvasElement
    context.imageSmoothingEnabled = false

    // Composite static terrain at whole-pixel coordinates. Fractional camera
    // movement then draws one continuous image instead of separate tile edges.
    for (const layer of tilemap.layers) {
      if (!layer.visible) continue
      for (const row of layer.data) {
        for (const tile of row) {
          if (!tile || tile.index < 0 || !tile.visible || tile.alpha === 0) continue
          const coords = tileset.getTileTextureCoordinates(tile.index) as { x: number; y: number } | null
          if (!coords) continue

          const halfWidth = tileset.tileWidth / 2
          const halfHeight = tileset.tileHeight / 2
          context.save()
          context.globalAlpha = layer.alpha * tile.alpha
          context.translate(
            Math.round(layer.x + tile.pixelX) + halfWidth,
            Math.round(layer.y + tile.pixelY) + halfHeight,
          )
          context.rotate(tile.rotation)
          context.scale(tile.flipX ? -1 : 1, tile.flipY ? -1 : 1)
          context.drawImage(
            source,
            coords.x + tileset.tileOffset.x, coords.y + tileset.tileOffset.y,
            tileset.tileWidth, tileset.tileHeight,
            -halfWidth, -halfHeight, tileset.tileWidth, tileset.tileHeight,
          )
          context.restore()
        }
      }
    }

    texture.refresh()
    tilemap.destroy()
  }

  scene.add.image(0, 0, key).setOrigin(0)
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
