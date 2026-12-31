import Phaser from 'phaser'
import { worlds } from '../game/world'
import type { WorldId } from '../game/world'

export const tileSize = 32
export const viewWidth = 768
export const viewHeight = 416

export function preloadArt(scene: Phaser.Scene, id: WorldId) {
  const { map, tiles } = worlds[id]
  const key = `${id}-terrain`
  if (!scene.cache.tilemap.exists(`${id}-map`)) scene.load.tilemapTiledJSON(`${id}-map`, map.data)
  if (!scene.textures.exists(key)) scene.load.spritesheet(key, tiles, { frameWidth: tileSize, frameHeight: tileSize })
}

export function prepareWorldArt(scene: Phaser.Scene, id: WorldId) {
  const key = `${id}-world-art`
  const terrain = `${id}-terrain`
  if (scene.textures.exists(key)) return

  const tilemap = scene.make.tilemap({ key: `${id}-map` })
  try {
    const tileset = tilemap.addTilesetImage(worlds[id].map.data.tilesets[0].name, terrain)
    if (!tileset) throw new Error(`Missing tileset for ${id}`)
    const texture = scene.textures.createCanvas(key, tilemap.widthInPixels, tilemap.heightInPixels)
    if (!texture) throw new Error(`Could not create map texture for ${id}`)
    const context = texture.getContext()
    const source = scene.textures.get(terrain).getSourceImage() as HTMLImageElement | HTMLCanvasElement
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
  } catch (error) {
    if (scene.textures.exists(key)) scene.textures.remove(key)
    throw error
  } finally {
    tilemap.destroy()
  }
}

export function paintWorld(scene: Phaser.Scene, id: WorldId) {
  prepareWorldArt(scene, id)
  scene.add.image(0, 0, `${id}-world-art`).setOrigin(0)
}

export function paintGround(scene: Phaser.Scene, id: WorldId) {
  const { map: { data: map }, groundOrigin } = worlds[id]
  const ground = map.layers[0].data!
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 24; x++) {
      const tile = ground[(y + groundOrigin.y) * map.width + x + groundOrigin.x]
      scene.add.image(x * tileSize, y * tileSize, `${id}-terrain`, (tile & 0x1fffffff) - 1).setOrigin(0)
    }
  }
}
