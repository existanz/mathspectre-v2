import type Phaser from 'phaser'
import charactersUrl from '../assets/characters.png'
import spellsUrl from '../assets/spells.png'

export type Character = 'hero' | 'moss' | 'root' | 'shade' | 'guardian'
export type Effect = 'compare' | 'add' | 'enemy' | 'shield' | 'impact'

const characters: Character[] = ['hero', 'moss', 'root', 'shade', 'guardian']
const effects: Effect[] = ['compare', 'add', 'enemy', 'shield', 'impact']
const framesPerRow = 8

export function preloadSprites(scene: Phaser.Scene) {
  const size = { frameWidth: 32, frameHeight: 32 }
  scene.load.spritesheet('characters', charactersUrl, size)
  scene.load.spritesheet('spells', spellsUrl, size)
}

export function prepareSprites(scene: Phaser.Scene) {
  const register = (key: string, texture: string, row: number, frames: number[], frameRate: number, repeat = 0) => {
    if (!scene.anims.exists(key)) scene.anims.create({
      key,
      frames: frames.map(frame => ({ key: texture, frame: row * framesPerRow + frame })),
      frameRate,
      repeat,
    })
  }
  characters.forEach((kind, row) => {
    register(kind + '-idle', 'characters', row, kind === 'hero' ? [0, 0, 1, 0] : [0, 1, 0, 3], kind === 'shade' ? 5 : 3, -1)
    register(kind + '-cast', 'characters', row, [0, 6, 7, 7, 0], 16)
  })
  register('hero-walk', 'characters', 0, [2, 3, 4, 5], 13, -1)
  effects.forEach((kind, row) => {
    register(kind + '-effect', 'spells', row, [0, 1, 2, 3, 4, 5, 6, 7], 20, kind === 'impact' || kind === 'shield' ? 0 : -1)
  })
}

export function character(scene: Phaser.Scene, kind: Character, x: number, y: number, motion: boolean) {
  const sprite = scene.add.sprite(x, y, 'characters', characters.indexOf(kind) * framesPerRow).setName(kind)
  if (motion) setIdle(sprite, true)
  return sprite
}

export function setIdle(sprite: Phaser.GameObjects.Sprite, motion: boolean) {
  if (motion) sprite.play(sprite.name + '-idle', true)
  else sprite.stop().setFrame(characters.indexOf(sprite.name as Character) * framesPerRow)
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
