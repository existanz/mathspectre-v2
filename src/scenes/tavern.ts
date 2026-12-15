import Phaser from 'phaser'
import barUrl from '../assets/tavern/bar.png'
import roomUrl from '../assets/tavern/room.png'
import bartenderUrl from '../assets/charasters/bartender.png'
import { showHealthChange } from './floating-number'
import { hero, setIdle } from './sprites'

export type TavernArea = 'bar' | 'room'

const objects = {
  bar: [
    { id: 'bartender', label: 'Бармен', x: 382, y: 175, width: 290, height: 128, foot: 256 },
    { id: 'hearth', label: 'Очаг', x: 133, y: 176, width: 117, height: 105, foot: 250 },
    { id: 'upstairs', label: 'В комнату', x: 614, y: 159, width: 74, height: 138, foot: 249 },
    { id: 'door', label: 'Выход в рощу', x: 713, y: 300, width: 70, height: 106, foot: 380 },
  ],
  room: [
    { id: 'bed', label: 'Кровать', x: 145, y: 217, width: 124, height: 171, foot: 324 },
    { id: 'safe', label: 'Сейф', x: 462, y: 173, width: 86, height: 119, foot: 252 },
    { id: 'downstairs', label: 'В бар', x: 661, y: 205, width: 155, height: 142, foot: 301 },
  ],
} as const

export const tavernObjects = (area: TavernArea) => objects[area]

export default class Tavern extends Phaser.Scene {
  private walker!: Phaser.GameObjects.Sprite
  private motion = true
  private area: TavernArea = 'bar'

  constructor() { super('Tavern') }

  preload() {
    if (!this.textures.exists('bartender')) this.load.image('bartender', bartenderUrl)
    if (!this.textures.exists('tavern-bar')) this.load.image('tavern-bar', barUrl)
    if (!this.textures.exists('tavern-room')) this.load.image('tavern-room', roomUrl)
  }

  create({ area, motion }: { area: TavernArea; motion: boolean }) {
    this.motion = motion
    this.area = area
    this.add.image(0, 0, 'tavern-' + area).setOrigin(0)
    if (area === 'bar') this.add.image(382, 156, 'bartender').setDisplaySize(64, 64).setCrop(0, 0, 48, 37)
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
    const floorTop = this.area === 'room' ? 306 : 246
    if (hits.length || pointer.y < floorTop) return
    this.walkTo(Phaser.Math.Clamp(pointer.x, 40, 728), Phaser.Math.Clamp(pointer.y, floorTop, 388))
  }

  private walkTo(x: number, y: number, arrive?: () => void) {
    const walker = this.walker
    this.tweens.killTweensOf(walker)
    const duration = Math.hypot(x - walker.x, y - walker.y) * 2
    if (!this.motion || duration < 25) {
      walker.setPosition(x, y)
      arrive?.()
      return
    }
    if (x !== walker.x) walker.setFlipX(x < walker.x)
    walker.play('hero-walk', true)
    this.tweens.add({
      targets: walker, x, y, duration,
      onComplete: () => { setIdle(walker, this.motion); arrive?.() },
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
