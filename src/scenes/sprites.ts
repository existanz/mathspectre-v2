import type Phaser from 'phaser'
import type { EnemyAppearance } from '../game/world'
import heroUrl from '../assets/charasters/hero-v2.png'
import enemies1Url from '../assets/charasters/enemies1-v2.png'
import spellsUrl from '../assets/spells.png'

export type Effect = 'compare' | 'add' | 'enemy' | 'shield' | 'impact'

export interface EnemySheet<T extends string> {
  key: string
  url: string
  frameSize?: number
  rows: readonly { id: T; idleFrameRate: number }[]
}

export const enemies1: EnemySheet<EnemyAppearance> = {
  key: 'enemies1',
  url: enemies1Url,
  frameSize: 64,
  rows: [
    { id: 'moss', idleFrameRate: 3 },
    { id: 'root', idleFrameRate: 3 },
    { id: 'shade', idleFrameRate: 5 },
    { id: 'guardian', idleFrameRate: 3 },
  ],
}

const effects: Effect[] = ['compare', 'add', 'enemy', 'shield', 'impact']
const framesPerRow = 8

export function preloadSprites<T extends string>(scene: Phaser.Scene, sheet: EnemySheet<T>) {
  const loadSheet = (key: string, url: string, size: number) => {
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth: size, frameHeight: size })
  }
  loadSheet('hero', heroUrl, 64)
  loadSheet(sheet.key, sheet.url, sheet.frameSize ?? 32)
  loadSheet('spells', spellsUrl, 32)
}

export function prepareSprites<T extends string>(scene: Phaser.Scene, sheet: EnemySheet<T>) {
  const register = (key: string, texture: string, row: number, frames: number[], frameRate: number, repeat = 0) => {
    if (!scene.anims.exists(key)) scene.anims.create({
      key,
      frames: frames.map(frame => ({ key: texture, frame: row * framesPerRow + frame })),
      frameRate,
      repeat,
    })
  }
  sheet.rows.forEach(({ id, idleFrameRate }, row) => {
    register(`${sheet.key}-${id}-idle`, sheet.key, row, [0, 1, 0, 3], idleFrameRate, -1)
    register(`${sheet.key}-${id}-cast`, sheet.key, row, [0, 6, 7, 7, 0], 16)
  })
  register('hero-idle', 'hero', 0, [0, 0, 1, 0], 3, -1)
  register('hero-cast', 'hero', 0, [0, 6, 7, 7, 0], 16)
  register('hero-walk', 'hero', 0, [2, 3, 4, 5], 13, -1)
  effects.forEach((kind, row) => {
    const burst = kind === 'impact' || kind === 'shield'
    register(kind + '-effect', 'spells', row, [0, 1, 2, 3, 4, 5, 6, 7], burst ? 20 : 15, burst ? 0 : -1)
  })
}

export function enemy<T extends string>(scene: Phaser.Scene, sheet: EnemySheet<T>, kind: NoInfer<T>, x: number, y: number, motion: boolean) {
  const row = sheet.rows.findIndex(({ id }) => id === kind)
  const sprite = scene.add.sprite(x, y, sheet.key, row * framesPerRow).setName(`${sheet.key}-${kind}`).setDisplaySize(32, 32)
  if (motion) setIdle(sprite, true)
  return sprite
}

export function hero(scene: Phaser.Scene, x: number, y: number, motion: boolean) {
  const sprite = scene.add.sprite(x, y, 'hero', 0).setName('hero').setDisplaySize(32, 32)
  if (motion) setIdle(sprite, true)
  return sprite
}

export function setIdle(sprite: Phaser.GameObjects.Sprite, motion: boolean) {
  const key = sprite.name + '-idle'
  if (motion) sprite.play(key, true)
  else sprite.stop().setFrame(sprite.anims.get(key).frames[0].textureFrame)
}

function effectFrame(kind: Effect) {
  return effects.indexOf(kind) * framesPerRow
}

export function spellIcon(scene: Phaser.Scene, kind: Effect, x: number, y: number) {
  return scene.add.image(x, y, 'spells', effectFrame(kind))
}

export function spellEffect(scene: Phaser.Scene, kind: Effect, x: number, y: number) {
  return scene.add.sprite(x, y, 'spells', effectFrame(kind))
    .setDepth(1).setScale(2).play(kind + '-effect')
}
