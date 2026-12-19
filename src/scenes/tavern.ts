import Phaser from 'phaser'
import shelfUrl from '../assets/common/tavern/shelf.png'
import potionsUrl from '../assets/common/tavern/potions.png'
import { worlds } from '../game/world'
import type { WorldId } from '../game/world'
import { showHealthChange } from './floating-number'
import { hero, setIdle } from './sprites'

export type TavernArea = 'bar' | 'room'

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

const roomFloorTop = 218
const roomAisle = 322
const roomFurniture = objects.room.map(({ x, y, width, height }) =>
  new Phaser.Geom.Rectangle(x - width / 2, y - height / 2, width, height))

export const tavernObjects = (area: TavernArea) => objects[area]

export default class Tavern extends Phaser.Scene {
  private walk?: Phaser.Tweens.TweenChain
  private walker!: Phaser.GameObjects.Sprite
  private motion = true
  private area: TavernArea = 'bar'
  private biome: WorldId = 'winter'

  init({ biome }: { biome: WorldId }) { this.biome = biome }

  constructor() { super('Tavern') }

  preload() {
    const { bartender, bar, room } = worlds[this.biome].tavern
    if (!this.textures.exists(`${this.biome}-bartender`)) this.load.image(`${this.biome}-bartender`, bartender)
    if (!this.textures.exists(`${this.biome}-tavern-bar`)) this.load.image(`${this.biome}-tavern-bar`, bar)
    if (!this.textures.exists(`${this.biome}-tavern-room`)) this.load.image(`${this.biome}-tavern-room`, room)
    if (!this.textures.exists('tavern-shelf')) this.load.image('tavern-shelf', shelfUrl)
    if (!this.textures.exists('tavern-potions')) this.load.image('tavern-potions', potionsUrl)
  }

  create({ area, motion }: { area: TavernArea; motion: boolean }) {
    this.walk = undefined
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
    for (const object of objects[area]) {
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
    this.events.once('shutdown', () => this.input.off('pointerdown', this.walkOnFloor, this))
  }

  visit(id: string) {
    const object = objects[this.area].find(entry => entry.id === id)
    if (object) {
      this.walkTo(object.x, object.foot, () => this.game.events.emit('canvas-action', 'tavern:' + id))
    }
  }

  private walkOnFloor(pointer: Phaser.Input.Pointer, hits: Phaser.GameObjects.GameObject[]) {
    const floorTop = this.area === 'room' ? roomFloorTop : 246
    if (hits.length || pointer.y < floorTop) return
    const x = Phaser.Math.Clamp(pointer.x, 40, 728)
    const y = Phaser.Math.Clamp(pointer.y, floorTop, 388)
    if (this.area === 'room' && roomFurniture.some(furniture => furniture.contains(x, y))) return
    this.walkTo(x, y)
  }

  private walkTo(x: number, y: number, arrive?: () => void) {
    const walker = this.walker
    this.walk?.stop()
    const direct = new Phaser.Geom.Line(walker.x, walker.y, x, y)
    const blocked = this.area === 'room' &&
      roomFurniture.some(furniture => Phaser.Geom.Intersects.LineToRectangle(direct, furniture))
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
