import type Phaser from 'phaser'
import type { Skill, Spell } from '../game/math'
import type { EnemyAppearance } from '../game/world'
import heroUrl from '../assets/common/characters/hero.png'
import trainingDummyUrl from '../assets/common/characters/training-dummy.png'
import enemies1Url from '../assets/level1/characters/enemies.png'
import enemies2Url from '../assets/level2/characters/enemies.png'
import enemies3Url from '../assets/level3/characters/enemies.png'
import enemies4Url from '../assets/level4/characters/enemies.png'
import enemies5Url from '../assets/level5/characters/enemies.png'
import enemies6Url from '../assets/level6/characters/enemies.png'
import enemies7Url from '../assets/level7/characters/enemies.png'
import spellsUrl from '../assets/common/spells.png'

export type Projectile = Skill | `${Skill}-upgrade`
export type Effect = Projectile | 'enemy' | 'shield' | 'impact'

export function projectileFor({ skill, rank }: Spell): Projectile {
  return rank === 2 ? `${skill}-upgrade` : skill
}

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
    { id: 'snowling', idleFrameRate: 3 },
    { id: 'frost-imp', idleFrameRate: 3 },
    { id: 'ice-spirit', idleFrameRate: 5 },
    { id: 'ice-guardian', idleFrameRate: 3 },
  ],
}

export const enemies2: EnemySheet<EnemyAppearance> = {
  key: 'enemies2',
  url: enemies2Url,
  frameSize: 64,
  rows: [
    { id: 'moss', idleFrameRate: 3 },
    { id: 'root', idleFrameRate: 3 },
    { id: 'shade', idleFrameRate: 5 },
    { id: 'guardian', idleFrameRate: 3 },
  ],
}

export const enemies3: EnemySheet<EnemyAppearance> = {
  key: 'enemies3',
  url: enemies3Url,
  frameSize: 64,
  rows: [
    { id: 'chameleon', idleFrameRate: 4 },
    { id: 'vine', idleFrameRate: 3 },
    { id: 'orchid', idleFrameRate: 5 },
    { id: 'jungle-guardian', idleFrameRate: 3 },
  ],
}

export const enemies4: EnemySheet<EnemyAppearance> = {
  key: 'enemies4',
  url: enemies4Url,
  frameSize: 64,
  rows: [
    { id: 'crab', idleFrameRate: 4 },
    { id: 'hermit', idleFrameRate: 3 },
    { id: 'tide', idleFrameRate: 5 },
    { id: 'crab-guardian', idleFrameRate: 3 },
  ],
}

export const enemies5: EnemySheet<EnemyAppearance> = {
  key: 'enemies5',
  url: enemies5Url,
  frameSize: 64,
  rows: [
    { id: 'scorpion', idleFrameRate: 4 },
    { id: 'scarab', idleFrameRate: 3 },
    { id: 'sand-spirit', idleFrameRate: 5 },
    { id: 'sand-guardian', idleFrameRate: 3 },
  ],
}

export const enemies6: EnemySheet<EnemyAppearance> = {
  key: 'enemies6',
  url: enemies6Url,
  frameSize: 64,
  rows: [
    { id: 'bat', idleFrameRate: 6 },
    { id: 'cave-crawler', idleFrameRate: 3 },
    { id: 'crystal-wisp', idleFrameRate: 5 },
    { id: 'crystal-guardian', idleFrameRate: 3 },
  ],
}

export const enemies7: EnemySheet<EnemyAppearance> = {
  key: 'enemies7',
  url: enemies7Url,
  frameSize: 64,
  rows: [
    { id: 'cinder-bat', idleFrameRate: 6 },
    { id: 'lava-beetle', idleFrameRate: 3 },
    { id: 'ember-wisp', idleFrameRate: 5 },
    { id: 'forge-golem', idleFrameRate: 3 },
    { id: 'caldera-drake', idleFrameRate: 4 },
  ],
}

const effectRows: Record<Effect, number> = {
  compare: 0,
  add: 1,
  subtract: 2,
  enemy: 7,
  shield: 3,
  impact: 4,
  'compare-upgrade': 5,
  'add-upgrade': 6,
  'subtract-upgrade': 8,
  multiply: 9,
  'multiply-upgrade': 10,
}
const framesPerRow = 8
export const trainingDummyKey = 'training-dummy'

export function preloadSprites<T extends string>(scene: Phaser.Scene, sheet: EnemySheet<T>) {
  const loadSheet = (key: string, url: string, size: number) => {
    if (!scene.textures.exists(key)) scene.load.spritesheet(key, url, { frameWidth: size, frameHeight: size })
  }
  loadSheet('hero', heroUrl, 64)
  loadSheet(sheet.key, sheet.url, sheet.frameSize ?? 32)
  loadSheet('spells', spellsUrl, 32)
  if (!scene.textures.exists(trainingDummyKey)) scene.load.image(trainingDummyKey, trainingDummyUrl)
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
  for (const [kind, row] of Object.entries(effectRows)) {
    const burst = kind === 'impact' || kind === 'shield'
    register(kind + '-effect', 'spells', row, [0, 1, 2, 3, 4, 5, 6, 7], burst ? 20 : 15, burst ? 0 : -1)
  }
}

export function enemy<T extends string>(scene: Phaser.Scene, sheet: EnemySheet<T>, kind: NoInfer<T>, x: number, y: number, motion: boolean, baseSize: number) {
  const row = sheet.rows.findIndex(({ id }) => id === kind)
  const size = kind === 'caldera-drake' ? baseSize * 1.25 : baseSize
  const sprite = scene.add.sprite(x, y, sheet.key, row * framesPerRow).setName(`${sheet.key}-${kind}`).setDisplaySize(size, size)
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
  return effectRows[kind] * framesPerRow
}

export function spellIconFrame(spell: Spell) {
  return effectFrame(projectileFor(spell))
}

export function spellIcon(scene: Phaser.Scene, spell: Spell, x: number, y: number) {
  return scene.add.image(x, y, 'spells', spellIconFrame(spell))
}

export function spellEffect(scene: Phaser.Scene, kind: Effect, x: number, y: number) {
  return scene.add.sprite(x, y, 'spells', effectFrame(kind))
    .setDepth(1).setScale(2).play(kind + '-effect')
}
