import Phaser from 'phaser'
import shelfUrl from '../assets/common/tavern/shelf.png'
import potionsUrl from '../assets/common/tavern/potions.png'
import { worlds } from '../game/world'
import type { WorldId } from '../game/world'
import { showHealthChange } from './floating-number'
import { hero, setIdle } from './sprites'

export type TavernArea = 'bar' | 'room'

const tavernTextures = (biome: WorldId) => {
  const { bartender, bar, room } = worlds[biome].tavern
  return {
    [`${biome}-bartender`]: bartender,
    [`${biome}-tavern-bar`]: bar,
    [`${biome}-tavern-room`]: room,
    'tavern-shelf': shelfUrl,
    'tavern-potions': potionsUrl,
  }
}

export function preloadTavernAssets(scene: Phaser.Scene, biome: WorldId) {
  for (const [key, url] of Object.entries(tavernTextures(biome))) {
    if (!scene.textures.exists(key)) scene.load.image(key, url)
  }
}

export function tavernAssetsReady(scene: Phaser.Scene, biome: WorldId) {
  return Object.keys(tavernTextures(biome)).every(key => scene.textures.exists(key))
}

const objects = {
  bar: [
    { id: 'bartender', label: 'Бармен', x: 382, y: 175, width: 290, height: 128, foot: 256 },
    { id: 'hearth', label: 'Очаг', x: 133, y: 176, width: 117, height: 105, foot: 250 },
    { id: 'upstairs', label: 'В комнату', x: 614, y: 159, width: 74, height: 138, foot: 249 },
    { id: 'door', label: 'Выход', x: 713, y: 300, width: 70, height: 106, foot: 380 },
  ],
  room: [
    { id: 'bed', label: 'Кровать', x: 145, y: 217, width: 124, height: 171, foot: 324 },
    { id: 'safe', label: 'Сейф', x: 462, y: 173, width: 86, height: 119, foot: 252 },
    { id: 'downstairs', label: 'В бар', x: 661, y: 205, width: 155, height: 142, foot: 301 },
  ],
} as const

const volcanoObjects = {
  bar: [
    { id: 'bartender', label: 'Бармен', x: 385, y: 162, width: 337, height: 128, foot: 244 },
    { id: 'hearth', label: 'Очаг', x: 149, y: 172, width: 122, height: 100, foot: 242 },
    { id: 'upstairs', label: 'В комнату', x: 607, y: 148, width: 82, height: 140, foot: 239 },
    { id: 'door', label: 'Выход', x: 708, y: 166, width: 92, height: 122, foot: 243 },
  ],
  room: [
    { id: 'bed', label: 'Кровать', x: 158, y: 170, width: 144, height: 138, foot: 254 },
    { id: 'safe', label: 'Сейф', x: 511, y: 153, width: 76, height: 89, foot: 216 },
    { id: 'downstairs', label: 'В бар', x: 680, y: 176, width: 150, height: 111, foot: 247 },
  ],
} as const

export const tavernObjects = (area: TavernArea) => objects[area]
type TavernObject = (typeof objects | typeof volcanoObjects)[TavernArea][number]

const furnitureBounds = (room: typeof objects.room | typeof volcanoObjects.room) =>
  room.map(({ x, y, width, height }) => new Phaser.Geom.Rectangle(x - width / 2, y - height / 2, width, height))
const roomFurniture = furnitureBounds(objects.room)
const volcanoFurniture = furnitureBounds(volcanoObjects.room)
const keyboardSpeed = 220
const floorLeft = 40
const floorRight = 728
const floorBottom = 388
const approachDepth = 16
const furnitureReach = 12
const approachResetMargin = 8

export default class Tavern extends Phaser.Scene {
  private walk?: Phaser.Tweens.TweenChain
  private walker!: Phaser.GameObjects.Sprite
  private direction = { x: 0, y: 0 }
  private approached = new Set<TavernObject['id']>()
  private pendingInteraction?: TavernObject['id']
  private motion = true
  private area: TavernArea = 'bar'
  private biome: WorldId = 'winter'
  private get areaObjects() { return (this.biome === 'volcano' ? volcanoObjects : objects)[this.area] }
  private get furniture() { return this.biome === 'volcano' ? volcanoFurniture : roomFurniture }
  private get floorTop() {
    if (this.biome === 'volcano') return this.area === 'room' ? 197 : 226
    return this.area === 'room' ? 218 : 246
  }

  init({ biome }: { biome: WorldId }) { this.biome = biome }

  constructor() { super('Tavern') }

  create({ area, motion }: { area: TavernArea; motion: boolean }) {
    this.walk = undefined
    this.direction = { x: 0, y: 0 }
    this.approached.clear()
    this.pendingInteraction = undefined
    this.motion = motion
    this.area = area
    this.add.image(0, 0, `${this.biome}-tavern-${area}`).setOrigin(0)
    if (area === 'bar') {
      this.add.image(382, 138, 'tavern-shelf')
      this.add.image(382, 156, `${this.biome}-bartender`).setDisplaySize(64, 64).setCrop(0, 0, 48, 37)
      this.add.image(466, 181, 'tavern-potions').setOrigin(.5, 1)
    }
    this.walker = hero(this, area === 'room' ? 632 : 610, area === 'room' ? 318 : 278, motion)
      .setDisplaySize(72, 72).setOrigin(.5, .61).setDepth(2)
    for (const object of this.areaObjects) {
      const { id, label, x, y, width, height, foot } = object
      const hit = this.add.rectangle(x, y, width, height, 0x000000, 0)
        .setInteractive({ useHandCursor: true })
      const caption = this.add.text(x, foot - 5, label, {
        fontFamily: 'system-ui, sans-serif', fontSize: 17, color: '#f5e1b5',
        backgroundColor: '#29221e', padding: { x: 6, y: 2 },
      }).setOrigin(.5, 1)
      hit.on('pointerover', () => {
        hit.setStrokeStyle(3, 0xf3ce85)
        caption.setColor('#fff2c7')
      })
      hit.on('pointerout', () => {
        hit.setStrokeStyle(0)
        caption.setColor('#f5e1b5')
      })
      hit.on('pointerdown', () => this.visit(id))
    }
    this.input.on('pointerdown', this.walkOnFloor, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', this.walkOnFloor, this)
      this.game.events.off(Phaser.Core.Events.POST_STEP, this.finishInteraction, this)
    })
  }

  visit(id: string) {
    const object = this.areaObjects.find(entry => entry.id === id)
    if (object) {
      this.walkTo(object.x, object.foot, () => this.interact(object))
    }
  }

  setDirection(x: number, y: number) {
    this.direction = { x, y }
    if (x || y) this.stopWalk()
  }

  update(_time: number, delta: number) {
    if (this.walk) return
    const walker = this.walker
    const { x, y } = this.direction
    if (x || y) {
      const step = keyboardSpeed * Math.min(delta, 50) / (1000 * Math.hypot(x, y))
      const targetX = Phaser.Math.Clamp(walker.x + x * step, floorLeft, floorRight)
      const targetY = Phaser.Math.Clamp(walker.y + y * step, this.floorTop, floorBottom)
      const nextX = this.canStandAt(targetX, walker.y) ? targetX : walker.x
      const nextY = this.canStandAt(nextX, targetY) ? targetY : walker.y
      if (nextX !== walker.x || nextY !== walker.y) {
        if (nextX !== walker.x) walker.setFlipX(nextX < walker.x)
        walker.setPosition(nextX, nextY)
        if (this.motion) walker.play('hero-walk', true)
        this.interact()
        return
      }
    }
    if (this.motion && walker.anims.currentAnim?.key === 'hero-walk') setIdle(walker, this.motion)
  }

  private canStandAt(x: number, y: number) {
    return this.area === 'bar' || !this.furniture.some(furniture => furniture.contains(x, y))
  }

  private inReach(object: TavernObject, margin = 0) {
    const horizontal = Math.abs(this.walker.x - object.x) - object.width / 2
    if (horizontal <= margin && Math.abs(this.walker.y - object.foot) <= approachDepth + margin) return true
    if (this.area === 'bar') return false
    const vertical = Math.abs(this.walker.y - object.y) - object.height / 2
    return Math.hypot(Math.max(0, horizontal), Math.max(0, vertical)) <= furnitureReach + margin
  }

  private interact(target?: TavernObject) {
    for (const object of this.areaObjects) {
      if (!this.inReach(object, approachResetMargin)) this.approached.delete(object.id)
    }
    const object = target ?? this.areaObjects.find(object => !this.approached.has(object.id) && this.inReach(object))
    if (!object) return
    this.approached.add(object.id)
    this.setDirection(0, 0)
    setIdle(this.walker, this.motion)
    // Doors and stairs can stop this scene. Let Phaser finish updating its tweens first.
    if (!this.pendingInteraction) this.game.events.once(Phaser.Core.Events.POST_STEP, this.finishInteraction, this)
    this.pendingInteraction = object.id
  }

  private finishInteraction() {
    const object = this.pendingInteraction
    this.pendingInteraction = undefined
    if (object && this.sys.isActive()) this.game.events.emit('canvas-action', 'tavern:' + object)
  }

  private walkOnFloor(pointer: Phaser.Input.Pointer, hits: Phaser.GameObjects.GameObject[]) {
    if (hits.length || pointer.y < this.floorTop) return
    const x = Phaser.Math.Clamp(pointer.x, floorLeft, floorRight)
    const y = Phaser.Math.Clamp(pointer.y, this.floorTop, floorBottom)
    if (!this.canStandAt(x, y)) return
    this.walkTo(x, y, () => this.interact())
  }

  private stopWalk() {
    this.walk?.stop()
    this.walk = undefined
  }

  private walkTo(x: number, y: number, arrive?: () => void) {
    const walker = this.walker
    this.stopWalk()
    this.direction = { x: 0, y: 0 }
    const direct = new Phaser.Geom.Line(walker.x, walker.y, x, y)
    const blocked = this.area === 'room' &&
      this.furniture.some(furniture => Phaser.Geom.Intersects.LineToRectangle(direct, furniture))
    const roomAisle = this.biome === 'volcano' ? 264 : 322
    const points = blocked ? [{ x: walker.x, y: roomAisle }, { x, y: roomAisle }, { x, y }] : [{ x, y }]
    let previous = { x: walker.x, y: walker.y }
    const legs = points.map(point => {
      const duration = Math.hypot(point.x - previous.x, point.y - previous.y) * 2
      previous = point
      return { ...point, duration }
    }).filter(leg => leg.duration > 0)

    if (!this.motion || !legs.length) {
      walker.setPosition(x, y)
      setIdle(walker, this.motion)
      arrive?.()
      return
    }
    walker.play('hero-walk', true)
    this.walk = this.tweens.chain({
      targets: walker,
      tweens: legs.map(leg => ({
        ...leg,
        onStart: () => { if (leg.x !== walker.x) walker.setFlipX(leg.x < walker.x) },
      })),
      onComplete: () => {
        this.walk = undefined
        setIdle(walker, this.motion)
        arrive?.()
      },
    })
  }

  showHealing(amount: number) {
    showHealthChange(this, this.walker, amount, this.motion)
  }

  setMotion(motion: boolean) {
    this.motion = motion
    setIdle(this.walker, motion)
  }
}
